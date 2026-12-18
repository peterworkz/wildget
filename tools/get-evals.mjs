// Downloads the 20 test photos once (CC0 photos from iNaturalist, experts agreed on the species).
import { writeFileSync, mkdirSync } from "node:fs"; import { SPECIES } from "./species.mjs";
const pick=["Erithacus rubecula","Parus major","Cyanistes caeruleus","Passer domesticus","Columba livia","Turdus merula","Pica pica","Myiopsitta monachus","Anas platyrhynchos","Larus michahellis","Ardea cinerea","Alcedo atthis","Upupa epops","Sciurus vulgaris","Vulpes vulpes","Felis catus","Podarcis muralis","Apis mellifera","Coccinella septempunctata","Vanessa atalanta"];
const used=new Set([110234248,21203884,3614281,147649105,213670096,264513886]); mkdirSync("../docs/evals",{recursive:true}); const out=[];
for(const sci of pick){const q=sci==="Felis catus"?"":"&quality_grade=research";
 const r=await(await fetch(`https://api.inaturalist.org/v1/observations?taxon_name=${encodeURIComponent(sci)}&photo_license=cc0${q}&order_by=votes&per_page=15`)).json();
 const o=r.results.filter(o=>!used.has(o.id)&&o.photos[0]?.license_code==="cc0")[4]; if(!o){console.log("none",sci);continue}
 const f=`evals/${sci.toLowerCase().replace(" ","-")}.jpg`; writeFileSync("../docs/"+f,Buffer.from(await(await fetch(o.photos[0].url.replace("square","medium"))).arrayBuffer()));
 out.push({file:f,expected:SPECIES.find(s=>s[1]===sci)[0],sci,source:`https://www.inaturalist.org/observations/${o.id}`});}
writeFileSync("../docs/evals/cases.json",JSON.stringify(out,null,1)); console.log(out.length);
