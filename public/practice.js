// Original practice material. These passages are prompts, never assumed transcripts.
const readings={
  English:[
    {title:'A small beginning',text:'Every useful idea starts somewhere. Sometimes it begins with a question, a short conversation, or something that does not work the way we expect. We do not need to know every step before we begin. We can try one small thing, notice what happens, and decide what to do next. Progress can be quiet, and it can happen at our own pace.'},
    {title:'A place to pause',text:'There is a small park near a busy road. In the morning, people walk through it on their way to work. By evening, the benches fill with friends sharing stories about their day. Nothing remarkable needs to happen there. A little shade, a familiar face, and a few minutes together are enough to make the place feel welcoming.'}
  ],
  Hindi:[
    {title:'एक छोटी शुरुआत',text:'हर नया काम एक छोटी शुरुआत से आगे बढ़ता है। कभी हमारे मन में एक सवाल आता है, तो कभी किसी से बात करते हुए नया विचार मिलता है। शुरू करने से पहले हर जवाब जानना ज़रूरी नहीं है। हम एक छोटा कदम उठा सकते हैं, उसका असर देख सकते हैं और फिर अगला कदम चुन सकते हैं। अपनी गति से आगे बढ़ना भी आगे बढ़ना है।'},
    {title:'एक परिचित जगह',text:'मेरे घर के पास एक छोटा सा बगीचा है। सुबह लोग वहाँ टहलने आते हैं और शाम को बच्चे खेलते हैं। एक बेंच पर अक्सर दो दोस्त बैठकर अपने दिन की बातें करते हैं। उस जगह में कुछ बहुत खास नहीं है, लेकिन वहाँ बैठकर अच्छा लगता है। कभी थोड़ी छाँव और किसी परिचित इंसान से बातचीत ही काफी होती है।'}
  ],
  Hinglish:[
    {title:'Ek chhoti shuruaat',text:'Har useful idea ki ek chhoti si beginning hoti hai. Kabhi ek question se, kabhi kisi friend ke saath conversation se. Shuru karne se pehle har answer pata hona zaroori nahi hai. Hum ek small step le sakte hain, dekh sakte hain ki kya hota hai, aur phir next step decide kar sakte hain. Apni pace par progress karna bhi progress hai.'},
    {title:'Ek familiar jagah',text:'Mere ghar ke paas ek small park hai. Morning mein log wahan walk karne aate hain, aur evening mein friends apne din ki stories share karte hain. Wahan kuch extraordinary nahi hota. Thodi shade, ek familiar face, aur saath mein kuch minutes kaafi hote hain. Kabhi simple moments hi poore din ka sabse achha part ban jaate hain.'}
  ]
};
export const topics=[
  {id:'project',English:'Something you are making',Hindi:'आप क्या बना रहे हैं?',Hinglish:'Aap kya bana rahe ho?',
    prompts:{English:'What are you making, who is it for, and what would you like to try next?',Hindi:'आप क्या बना रहे हैं, यह किसके लिए है और आगे क्या करना चाहेंगे?',Hinglish:'Aap kya bana rahe ho, kis ke liye, aur next kya try karna chahoge?'}},
  {id:'place',English:'A place you know well',Hindi:'आपकी परिचित जगह',Hinglish:'Ek familiar jagah',
    prompts:{English:'Describe a place you know well. What would a first-time visitor notice?',Hindi:'किसी परिचित जगह के बारे में बताइए। पहली बार आने वाले व्यक्ति को वहाँ क्या दिखेगा?',Hinglish:'Ek familiar jagah describe karo. Pehli baar aane wala person kya notice karega?'}},
  {id:'idea',English:'One thing you would change',Hindi:'आप क्या बदलना चाहेंगे?',Hinglish:'Ek cheez jo aap badalna chahoge',
    prompts:{English:'Choose one everyday thing you would change. Explain your reason and a possible first step.',Hindi:'रोज़मर्रा की एक चीज़ चुनिए जिसे आप बदलना चाहेंगे। वजह और पहला कदम बताइए।',Hinglish:'Ek everyday cheez choose karo jo aap change karna chahoge. Apna reason aur first step explain karo.'}},
  {id:'custom',English:'My own topic',Hindi:'मेरा अपना विषय',Hinglish:'Mera apna topic'}
];
export function passage(language,index=0){const list=readings[language]||readings.English;return list[index%list.length];}
