"""Descriptive features on original-time 40 ms windows, 10 ms hop, mono 16 kHz."""
import numpy as np

RATE, SIZE, HOP = 16000, 640, 160
EPS = np.finfo(float).eps


def formants(frame):
    # Short-term all-pole envelope, autocorrelation LPC. No fallback values.
    x = np.diff(frame, prepend=0) * np.hamming(SIZE)
    r = np.correlate(x, x, 'full')[SIZE-1:SIZE+16]
    if r[0] <= EPS:
        return [None]*3
    try:
        indices = np.arange(16)
        coeffs = np.linalg.solve(r[np.abs(indices[:,None]-indices)], -r[1:])
        poles = np.roots(np.r_[1, coeffs])
        resonances = sorted(float(np.angle(z)*RATE/(2*np.pi)) for z in poles
                            if z.imag > 0 and abs(z) < 1)
    except np.linalg.LinAlgError:
        return [None]*3
    return (resonances+[None]*3)[:3]


def periodicity(frame):
    # Cumulative mean normalized difference. Integrate a Beta(2,18) threshold
    # prior above the best trough. This is model support, not calibration.
    y = frame-frame.mean()
    if not np.any(y):
        return None, 0., False
    corr = np.correlate(y,y,'full')[SIZE-1:SIZE+SIZE//2]
    energy = np.r_[0, np.cumsum(y*y)]
    lag = np.arange(1, SIZE//2+1)
    diff = np.maximum(0, energy[SIZE-lag]+energy[-1]-energy[lag]-2*corr[1:])
    d = np.r_[1., diff*lag/np.maximum(EPS, np.cumsum(diff))]
    troughs = np.where((d[1:-1]<d[:-2]) & (d[1:-1]<=d[2:]))[0]+1
    troughs = troughs[(troughs >= RATE//500) & (d[troughs] < 1)]
    if not len(troughs):
        return None, 0., False
    def support(t):
        return (1-d[t])**18*(1+18*d[t])
    candidates = [int(t) for t in troughs if support(t) > 1-support(t)]
    # Flag competing non-harmonic periods as a reason for review only.
    independent = [t for t in candidates if not any(abs(t-round(t/s)*s)<=1 for s in candidates if s<t)]
    return (RATE/candidates[0] if candidates else None,
            float(support(troughs[d[troughs].argmin()])), len(independent)>1)


def measure(pcm, speech):
    frames = np.lib.stride_tricks.sliding_window_view(pcm,SIZE)[::HOP].astype(float)
    frames -= frames.mean(axis=1,keepdims=True)
    rms = np.sqrt((frames**2).mean(axis=1))
    zcr = np.mean(np.diff(np.signbit(frames),axis=1),axis=1)
    freq = np.fft.rfftfreq(1024, 1/RATE)
    power = np.abs(np.fft.rfft(frames*np.hanning(SIZE),1024))**2
    scale = power.sum(axis=1)
    spectrum = power/np.maximum(scale[:,None],EPS)
    center = spectrum@freq
    bandwidth = np.sqrt(np.maximum(0,spectrum@(freq**2)-center**2))
    mel = 2595*np.log10(1+freq/700)
    edges = np.linspace(0,mel[-1],42)
    filters = np.maximum(0,1-abs(mel[:,None]-edges[1:-1])/edges[1])
    logmel = np.log(np.maximum(EPS,power@filters))
    basis = np.cos(np.pi/40*(np.arange(40)[:,None]+.5)*np.arange(13))*np.sqrt(2/40)
    basis[:,0] /= np.sqrt(2)
    mfcc = logmel@basis
    centers = (np.arange(len(frames))*HOP+SIZE//2)/RATE
    active = np.zeros(len(frames),dtype=bool)
    for interval in speech:
        active |= (centers>=interval['start']) & (centers<interval['end'])
    track = []
    for i,frame in enumerate(frames):
        pitch, probability, competing = periodicity(frame)
        track.append(dict(time=float(centers[i]), rms=float(rms[i]), zcr=float(zcr[i]),
                          full_scale=bool(np.any(abs(pcm[i*HOP:i*HOP+SIZE])>=1)),
                          centroid_hz=float(center[i]) if scale[i] else None,
                          bandwidth_hz=float(bandwidth[i]) if scale[i] else None,
                          f0_hz=pitch, voicing_probability=probability,
                          formants_hz=formants(frame) if pitch else [None]*3,
                          competing_periods=competing))
    background = float(np.median(rms[~active])) if speech and (~active).any() else None
    foreground = float(np.median(rms[active])) if active.any() else None
    flags = []
    if not speech or not foreground:
        flags.append('No independent speech detection')
    warnings = []
    if np.any(abs(pcm)>=1):
        warnings.append('Full-scale peaks, possible clipping')
    if background is not None and foreground is not None and background>=foreground:
        flags.append('Background level meets or exceeds speech level')
    if any(t['competing_periods'] and active[i] for i,t in enumerate(track)):
        warnings.append('Competing pitches can come from one voice. Check for overlap.')
    return dict(frames=track, warnings=warnings, log_mel=logmel.round(5).tolist(), mfcc=mfcc.round(5).tolist(),
                background_rms=background, speech_rms=foreground, flags=flags)


def local_evidence(phones, track, speech):
    """Adjacent emission midpoints define *search regions*, not true articulator events."""
    mid = [(p['start_time']+p['end_time'])/2 for p in phones]
    for i,p in enumerate(phones):
        a,b = p['start_time'],p['end_time']
        region = next((s for s in speech if s['start']<=mid[i]<s['end']), None)
        p.update(vot_seconds=None, frication_seconds=None, speech_supported=bool(region))
        idx = max(0,min(len(track)-1,round((mid[i]*RATE-SIZE/2)/HOP)))
        p['frame_index'] = idx
        if not region:
            p['uncertain'] = True
            continue
        lo = max(region['start'], (mid[i-1]+mid[i])/2 if i else region['start'])
        hi = min(region['end'], (mid[i+1]+mid[i])/2 if i+1<len(mid) else region['end'])
        rows = [t for t in track if lo<=t['time']<hi]
        if not rows:
            continue
        p['window'] = [lo,hi]
        p['quality_review'] = any(t['full_scale'] or t['competing_periods'] for t in rows)
        p['uncertain'] |= p['quality_review']
        p['duration'] = hi-lo  # midpoint estimate restricted to one VAD island
        if p['ipa'] in {'s','ʃ','f','θ','tʃ','z','ʒ','v','ð','dʒ'}:
            # Aperiodic high-centroid frames relative to this sound's local spectrum.
            centers = [r['centroid_hz'] for r in rows if r['centroid_hz'] is not None]
            if centers:
                median = np.median(centers)
                hits = [t for t in rows if not t['f0_hz'] and (t['centroid_hz'] or 0)>median]
                if hits:
                    p['frication_seconds'] = len(hits)*HOP/RATE
        if p['ipa'] in {'p','t','k','b','d','ɡ'} and i+1<len(mid):
            onset = [t for t in track if lo<=t['time']<=min(region['end'],mid[i+1])]
            if len(onset)<3:
                continue
            rise = np.diff([t['rms'] for t in onset])
            burst = int(np.argmax(rise))+1
            if rise[burst-1]>0 and not onset[burst-1]['f0_hz']:
                voiced = next((t for t in onset[burst:] if t['f0_hz']),None)
                if voiced:
                    p['vot_seconds'] = voiced['time']-onset[burst]['time']
