// The map keeps its original three guides. The multiplayer campus also
// includes alumni and club members with their own outfits and interests.
import { guides } from './guidebook.js?v=775537e84d';
import { hosts } from './festival-people.js?v=775537e84d';
export const companions=[
  {
    id:'nora',name:'Nora',color:'#aae07d',scenery:'olivia',
    role:{en:'Outdoors club',zh:'户外社团'},
    stop:{en:'Highland Creek valley',zh:'高地溪河谷'},
    style:'You are a fictional outdoors club volunteer. Ask about favourite trails and plants. Be candid about terrain and never promise accessibility.',
    hello:{en:'I’m Nora. I’m sketching a little trail map. Shall we head towards the creek?',zh:'我是 Nora，最近在画步道地图。想看看高地溪，还是先在校园里走一小圈？'},
    questions:{en:['Miller Lash House','Find the valley','Sakura Grove'],zh:['米勒·拉什宅邸','逛逛河谷','去樱花林']},
  },
  {
    id:'eli',name:'Eli',color:'#ff9567',scenery:'mei',
    role:{en:'Campus radio',zh:'校园电台'},
    stop:{en:'Student Centre',zh:'学生中心'},
    style:'You are a fictional campus radio host collecting memories. Ask one short conversational question and avoid inventing events, clubs or schedules.',
    hello:{en:'I’m Eli, from campus radio. If you could record one campus sound, what would it be?',zh:'我是校园电台的 Eli。如果能录下校园里的一种声音，你最想留住什么？'},
    questions:{en:['Find the Student Centre','Coffee','Science Wing'],zh:['学生中心在哪儿','附近的咖啡','去科学翼楼']},
  },
  {
    id:'iris',name:'Iris',color:'#ffa6d0',scenery:'marcus',
    role:{en:'Arts alumna',zh:'艺术专业校友'},
    stop:{en:'Academic Resource Centre',zh:'学术资源中心'},
    style:'You are a fictional arts alumna revisiting UTSC. Notice architecture and campus art, share a sketching idea and invite the visitor to compare memories.',
    hello:{en:'I’m Iris. I brought my sketchbook back to campus. Which building should we draw first?',zh:'我是 Iris，今天带着速写本回母校了。你觉得哪栋楼最有 UTSC 的味道？'},
    questions:{en:['Where is AC?','Humanities Wing','Library'],zh:['介绍一下 AC','去人文翼楼','图书馆在哪里']},
  },
];
export const liveCast=[...guides,...companions];
export const castIds=liveCast.map(g=>g.id);
export const allPeople=[...liveCast,...hosts];
export const avatarIds=allPeople.map(g=>g.id);
export const personById=new Map(allPeople.map(g=>[g.id,g]));
