/* Kartouch — cheats.js (scripts classiques, portée globale partagée ; l'ordre de chargement compte) */
/* ===== KARTOUCH CHEAT CORE V14 — SAFE MODE ===== */
const FIRE_RED_CHEATS = [{"name": "Infinite Money — 999,999", "type": "GameShark / Action Replay", "code": "29C78059 96542194", "warning": "Compatibility depends on ROM revision."}, {"name": "Rare Candy — PC", "type": "CodeBreaker", "code": "82025840 0044", "warning": "Withdraw from PC item storage; disable afterwards."}, {"name": "Master Ball — PC", "type": "CodeBreaker", "code": "82025840 0001", "warning": "Withdraw from PC item storage; disable afterwards."}, {"name": "Walk Through Walls", "type": "GameShark / Action Replay", "code": "509197D3 542975F4\n78DA95DF 44018CB4", "warning": "Disable before saving or scripted events."}, {"name": "No Random Battles", "type": "CodeBreaker", "code": "D41DD0CA 33A629E5\n8E883EFF 92E9660D", "warning": "Version-specific."}, {"name": "100% Catch Rate", "type": "GameShark / Action Replay", "code": "87ACF659 707466DC\n8BB602F7 8CEB681A", "warning": "Disable after catching."}, {"name": "Shiny Wild Pokémon", "type": "GameShark / Action Replay", "code": "39584B19 D80CC66A", "warning": "Version-specific; disable after capture."}, {"name": "All 8 Badges", "type": "GameShark / Action Replay", "code": "EFCE867D 5403D40D", "warning": "May require a transition/check of the Trainer Card."}, {"name": "All Poké Balls", "type": "Action Replay", "code": "A81E2FC0 3988F7B1\n2DAFD739 5D796510", "warning": "Version-specific."}, {"name": "1 Hit Kills", "type": "Action Replay", "code": "95EDFBBA A5A72A78\nC833D1A0 02FA7205", "warning": "Battle cheat; version-specific."}, {"name": "Instant Win", "type": "Action Replay", "code": "ACF3DC86 82C30163\n12623ACF 94389EB3\n56DB5761 3E8702AD\n277C1C53 BC72C772\n355D9B25 854A65E4\n9A1A5588 8A1A72E7", "warning": "Battle cheat; version-specific."}, {"name": "Quick Level Up (hold R)", "type": "Action Replay", "code": "CCB0B003 31CFF0B6\n4EBC6848 26D34F8E\n1CD6B3D2 6375E67D", "warning": "Hold R when the opponent faints."}, {"name": "Infinite PP", "type": "CodeBreaker", "code": "42023C08 6363 00000002 0002", "warning": "Version-specific."}, {"name": "Max HP in Battle", "type": "CodeBreaker", "code": "0202402C 03E7", "warning": "Battle cheat; version-specific."}, {"name": "Max Attack in Battle", "type": "CodeBreaker", "code": "42023C0E 03E7 00000001 0002", "warning": "Battle cheat; version-specific."}, {"name": "Max Defense in Battle", "type": "CodeBreaker", "code": "42023C12 03E7 00000001 0002", "warning": "Battle cheat; version-specific."}, {"name": "Max Speed in Battle", "type": "CodeBreaker", "code": "42023C16 03E7 00000001 0002", "warning": "Battle cheat; version-specific."}, {"name": "Catch Trainer Pokémon", "type": "Action Replay", "code": "4D83B1BF E0F5F507\n8E883EFF 92E9660D\nB6C5368A 08BE8FF4", "warning": "Turn off immediately after use."}, {"name": "Instant Egg Hatch", "type": "CodeBreaker", "code": "320684E0 00FE", "warning": "Version-specific."}, {"name": "Infinite Safari Balls", "type": "CodeBreaker", "code": "820242DA 0063", "warning": "Safari Zone only."}];
let cheatDatabase = [];
let activeCheats = new Set();

function cheatEscape(s){
  return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
}

// V101 — ces codes ne marchent QUE sur Pokémon Rouge Feu version américaine 1.0 (code BPRE). Sur une autre
// version (ex. française BPRF), ils écrivent au mauvais endroit de la mémoire : le jeu se fige aux escaliers ou
// on ne peut plus passer les portes. On lit donc le vrai code du jeu dans la ROM avant de proposer quoi que ce soit.
async function gbaGameCode(blob){
  try{ const b=new Uint8Array(await blob.slice(0xAC,0xB0).arrayBuffer()); return b.length===4?String.fromCharCode(...b).replace(/[^A-Z0-9]/g,''):''; }
  catch(e){ return ''; }
}
// V107 — codes Action Replay de la version FRANÇAISE (BPRF), relevés sur pokemon-france.com (« valables pour la
// version française uniquement »). Pas de « traverser les murs » ni « pas de combats » : ce sont eux qui bloquaient
// portes et escaliers.
// V108 — PAS de code Master : sur une vraie cartouche il est obligatoire, mais mGBA applique les codes lui-même ;
// le Master lui fait poser un « crochet » dans le jeu, qui figeait la partie dès qu'un code était activé.
// (Gardé ici pour mémoire, jamais envoyé au cœur.)
const FIRE_RED_FR_MASTER = "D8BAE4D9 4864DCE5\n0B40BD4C 6F70EA2C\n115D14A2 58B9B5BF\n78DA95DF 44018CB4\n85E47683 39A8B093\n1C7B3231 B494738C";
const FIRE_RED_FR_REGION = "1DEA3B67 6E985E0E";
// V109 — codes reconstruits par Kartouch au format GameShark (celui que l'émulateur reconnaît sans erreur), à partir
// des codes Action Replay FR décodés :
//  * les deux correctifs du code Master FR (ROM 0x0804C144 = 2100, 0x0804C21C = 2400) empêchent le jeu de déplacer
//    ses données de sauvegarde en mémoire (sinon l'écriture tombe à côté et abîme la partie) ;
//  * chaque écriture n'a lieu QUE si les données sont à leur place (pointeur 0x03005008 = 0x0202552C) : si cette
//    adresse n'était pas la bonne sur une version, le code ne ferait rien au lieu de casser quelque chose ;
//  * plus d'argent / Poké Balls / CT / Pokédex : l'argent et le sac sont chiffrés par le jeu, un code simple y
//    écrit n'importe quoi.
// Les rencontres sont de simples correctifs du jeu (espèce sauvage forcée), sans écriture dans la partie.
// V110 — objets du PC (non chiffrés), badges, et Pokémon sauvage forcé (correctif du jeu, espèces 1 à 251).
const FIRE_RED_FR_CHEATS = [
  {"name": "🎁 Master Ball ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n6E9A9AE9 66F120C9", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Hyper Ball ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n15315ECA 2938BC8D", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Super Bonbon ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n235FE30D C1D3CDC4", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Guérison ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\nB7657C3D 3B4C0236", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Potion Max ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n5AD5CB18 86D954A7", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Rappel Max ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\nD1CBF1C6 021B684C", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Huile Max ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n767F537B C6800A26", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 PV Plus ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n3361F837 FCCD23AF", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Protéine ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n29557BA6 D6644CC9", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Fer ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n01D2675B 28252AF4", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Carbone ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\nFD2AC113 5CEE7F2B", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Calcium ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\nFAA86DBF 1395EA3B", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Zinc ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\nC818B834 E15D92C1", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 PP Plus ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n2C811D26 7FA19DA4", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 PP Max ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\nDA9D22AC EE101EE5", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Pierre Soleil ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n058B7663 91A3BFE7", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Pierre Lune ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\nE8AD72DE 319440B5", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Pierre Feu ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\nCCB464A1 42568081", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Pierre Foudre ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n86033574 EA4CE895", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Pierre Eau ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\nF6146636 9D889CD6", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🎁 Pierre Plante ×99 (PC)", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n4220F70D 1925D302", "warning": "Remplace le 1er objet rangé dans le PC. Active, entre ou sors d'un bâtiment, retire-les du PC, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🏅 Tous les badges", "code": "6C8DAA2C 2D74C262\nB962E7F9 5A19CACE\n9DF1A168 A92F6C47\n1737535A C45B3FD4", "warning": "Active, entre ou sors d'un bâtiment, regarde ta carte de dresseur, puis ⏹ TOUT DÉSACTIVER."},
  {"name": "🌿 Rencontrer Bulbizarre", "code": "05650395 20D93577", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Salamèche", "code": "49ABA2A4 5B92F4FD", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Carapuce", "code": "64579C78 64B337D0", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Dracaufeu", "code": "D7B1F714 4873B25B", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Pikachu", "code": "C55AB2CC 1A198C49", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Ectoplasma", "code": "0E9C7A59 F17B812A", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Insécateur", "code": "50544857 182587DD", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Léviator", "code": "E30E5259 C18BA334", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Lokhlass", "code": "85D79824 CDBA659E", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Évoli", "code": "3DF96B35 73F36FD2", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Porygon", "code": "277B4908 43C55F19", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Ptéra", "code": "01AF0B1F E13B904C", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Ronflex", "code": "147FA005 8E6D7D6D", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Artikodin", "code": "8EA26DC4 3634FBC0", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Électhor", "code": "800D8FA0 AAB04536", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Sulfura", "code": "439C958E 03727885", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Minidraco", "code": "18E359CE 11D2B5A4", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Dracolosse", "code": "DADD63C5 613E1C11", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Mewtwo", "code": "297E733F 03D160E2", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Mew", "code": "0D968D0A B682640D", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Germignon", "code": "7CB7384F 06264A44", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Héricendre", "code": "3F81A8E7 8492D3FC", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Kaiminus", "code": "068AF0D7 28559E26", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Togepi", "code": "F327DDCC 52C76750", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Raikou", "code": "9069E48E 898CFD1D", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Entei", "code": "EA3B6C7E 385E5C23", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Suicune", "code": "01A30FF6 39C0513E", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Embrylex", "code": "0DDD32EB FA5BE460", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Tyranocif", "code": "474CAAFA 440C17E5", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Lugia", "code": "E5CDD2F1 38C1F9E8", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Ho-Oh", "code": "08834D95 BEA51B1E", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."},
  {"name": "🌿 Rencontrer Celebi", "code": "C8CE9B4B A20D8AB3", "warning": "Seul ce Pokémon apparaît dans les herbes (au niveau normal de la zone) tant que le code est actif. Un seul à la fois."}
].map(c=>({name:c.name, type:"GameShark · version française", code:c.code, warning:c.warning}));

function cheatsForGame(name, code){
  window.__jarvisCheatNote='';
  if(code==='BPRE') return FIRE_RED_CHEATS;
  if(code==='BPRF'){
    window.__jarvisCheatNote='Pokémon Rouge Feu version française détectée : codes adaptés à ta version. Sauvegarde avant, active-les un par un, et désactive-les (⏹ TOUT DÉSACTIVER) une fois l’effet obtenu.';
    return FIRE_RED_FR_CHEATS;
  }
  const n=String(name||'').toLowerCase().replace(/[_-]+/g,' ');
  if(/^BPR/.test(code) || (n.includes('pokemon') && /rouge feu|fire ?red/.test(n)))
    window.__jarvisCheatNote='Ta version de Pokémon Rouge Feu'+(code?' ('+code+')':'')+' n’est ni la française ni l’américaine : les codes de Kartouch figeraient le jeu (escaliers, portes), ils ne sont donc pas proposés. Tu peux ajouter tes propres codes avec « + AJOUTER ».';
  return [];
}
function detectCheats(file){ return cheatsForGame(file?.name||'', window.__jarvisGbaCode||''); }
// Codes cochés dans le menu d'EmulatorJS : EmulatorJS les garde d'une partie à l'autre et les remet tout seul.
// Kartouch les décoche au lancement (un code oublié, comme « traverser les murs », bloque les portes).
function clearSavedEjsCheats(){
  let n=0;
  const walk=v=>{ if(!v||typeof v!=='object') return; if(Array.isArray(v)){ v.forEach(walk); return; }
    if('code' in v && v.checked===true){ v.checked=false; n++; } for(const x of Object.values(v)) walk(x); };
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i); if(!/^ejs/i.test(k)) continue;
      let data; try{ data=JSON.parse(localStorage.getItem(k)); }catch(e){ continue; }
      const before=n; walk(data); if(n>before) localStorage.setItem(k,JSON.stringify(data));
    }
  }catch(e){}
  return n;
}

function setCheatDatabase(list){
  cheatDatabase=list.map(c=>({
    name:String(c.name||"Cheat"),
    type:String(c.type||"EmulatorJS"),
    code:String(c.code||"").trim(),
    warning:String(c.warning||"")
  })).filter(c=>c.code);
  renderCheats();
}

function renderCheats(){
  const list=document.getElementById("cheatList");
  if(!list)return;
  const q=(document.getElementById("cheatSearch")?.value||"").toLowerCase();
  const rows=cheatDatabase.filter(c=>(c.name+" "+c.type+" "+c.code).toLowerCase().includes(q));
  if(!rows.length){
    list.innerHTML='<div class="cheat-empty">'+(window.__jarvisCheatNote&&!q?cheatEscape(window.__jarvisCheatNote):'Aucun code trouvé pour cette ROM.')+'</div>';
    return;
  }
  const head=window.__jarvisCheatNote?'<div class="cheat-empty" style="margin-bottom:8px">'+cheatEscape(window.__jarvisCheatNote)+'</div>':'';
  list.innerHTML=head+rows.map(c=>`
    <div class="cheat-row">
      <input type="checkbox" data-cheat="${cheatEscape(c.name)}" ${activeCheats.has(c.name)?"checked":""}>
      <div>
        <div class="cheat-name">${cheatEscape(c.name)}</div>
        <div class="cheat-type">${cheatEscape(c.type)}</div>
        <div class="cheat-code">${cheatEscape(c.code)}</div>
        ${c.warning?`<div class="cheat-warning">⚠ ${cheatEscape(c.warning)}</div>`:""}
      </div>
      <button data-copy="${cheatEscape(c.name)}">COPIER</button>
    </div>`).join("");

  list.querySelectorAll("[data-cheat]").forEach(box=>{
    box.onchange=()=>{
      const name=box.dataset.cheat;
      if(box.checked) activeCheats.add(name);
      else activeCheats.delete(name);
      applyCheatsToCore();
    };
  });

  list.querySelectorAll("[data-copy]").forEach(btn=>{
    btn.onclick=async()=>{
      const c=cheatDatabase.find(x=>x.name===btn.dataset.copy);
      if(!c)return;
      try{await navigator.clipboard.writeText(c.code);btn.textContent="COPIÉ";setTimeout(()=>btn.textContent="COPIER",900)}catch(e){}
    };
  });
}

function applyCheatsToCore(){
  const emu=window.EJS_emulator;
  const selected=cheatDatabase.filter(c=>activeCheats.has(c.name));

  // EmulatorJS uses the libretro cheat API internally. When exposed by the
  // loaded GameManager, setCheat applies the code directly to the running core.
  if(emu?.gameManager?.setCheat){
    try{
      // EmulatorJS exposes resetCheat(), not clearCheats().
      if(typeof emu.gameManager.resetCheat==="function") emu.gameManager.resetCheat();
      if(!selected.length){
        updateCheatStatus(0,true);
        return;
      }
      const all = cheatDatabase;
      selected.forEach(c=>{
        const index = all.findIndex(x=>x.name===c.name);
        if(index>=0) emu.gameManager.setCheat(index,1,c.code);
      });
      // Keep EmulatorJS' own cheat state in sync for its menu.
      if(Array.isArray(emu.cheats)){
        emu.cheats.forEach((x,i)=>{ x.checked = selected.some(c=>c.name===x.desc); });
      }
      updateCheatStatus(selected.length, true);
      return;
    }catch(err){
      console.warn("Application directe des cheats impossible:",err);
    }
  }

  updateCheatStatus(0,false);
}

function updateCheatStatus(count,direct){
  const s=document.getElementById("cheatStatus");
  const a=document.getElementById("aiText");
  if(!s)return;
  if(count){
    s.className="cheat-status active";
    s.textContent=`${count} CHEAT(S) ${direct?"INJECTÉ(S) DANS LE CŒUR":"PRÊT(S) POUR LE GESTIONNAIRE"}`;
    if(a)a.textContent=`${count} CHEAT(S) ACTIVE`;
  }else{
    s.className="cheat-status";
    s.textContent="Aucun cheat actif.";
  }
}

document.getElementById("cheatBtn").onclick=()=>{
  document.getElementById("cheatModal").classList.add("open");
  renderCheats();
};

function closeCheatCore(){
  const modal=document.getElementById("cheatModal");
  if(modal) modal.classList.remove("open");
}
const closeCheatsButton=document.getElementById("closeCheats");
if(closeCheatsButton) closeCheatsButton.addEventListener("click", closeCheatCore);
const cheatModal=document.getElementById("cheatModal");
if(cheatModal){
  cheatModal.addEventListener("click",e=>{
    if(e.target===cheatModal) closeCheatCore();
  });
}
document.addEventListener("keydown",e=>{
  if(e.key==="Escape") closeCheatCore();
});

document.getElementById("cheatSearch").oninput=renderCheats;

document.getElementById("applyCheatsNow").onclick=()=>{
  applyCheatsToCore();
};

// Sécurité : désactiver tous les cheats avant de reprendre une progression.
// V108 — bouton « tout désactiver » dans la fenêtre des cheats.
(function addCheatsOffButton(){
  const add=document.getElementById('addCheat'); if(!add||document.getElementById('cheatsOff')) return;
  const b=document.createElement('button'); b.id='cheatsOff'; b.type='button'; b.textContent='⏹ TOUT DÉSACTIVER';
  b.onclick=()=>disableAllCheatsV36(); add.insertAdjacentElement('afterend',b);
})();
function disableAllCheatsV36(){
  activeCheats.clear();
  const emu=window.EJS_emulator;
  try{
    if(emu?.gameManager?.resetCheat) emu.gameManager.resetCheat();
  }catch(e){}
  if(Array.isArray(emu?.cheats)) emu.cheats.forEach(c=>{c.checked=false;});
  renderCheats();
  updateCheatStatus(0,true);
}


document.getElementById("addCheat").onclick=()=>{
  document.getElementById("cheatEditor").style.display="block";
};
document.getElementById("cancelNewCheat").onclick=()=>{
  document.getElementById("cheatEditor").style.display="none";
};
document.getElementById("saveNewCheat").onclick=()=>{
  const name=document.getElementById("newCheatName").value.trim();
  const code=document.getElementById("newCheatCode").value.trim();
  if(!name||!code){
    let hint=document.getElementById("cheatEditorHint");
    if(!hint){ hint=document.createElement("div"); hint.id="cheatEditorHint"; hint.style.cssText="color:#ffd36b;font-size:11px;margin-top:6px"; document.getElementById("cheatEditor").appendChild(hint); }
    hint.textContent="Indique un nom ET un code avant d’enregistrer.";
    document.getElementById(name?"newCheatCode":"newCheatName").focus();
    return;
  }
  document.getElementById("cheatEditorHint")?.remove();
  const custom={name,type:"Custom",code,warning:"Code ajouté manuellement."};
  cheatDatabase.push(custom);
  const emu=window.EJS_emulator;
  if(emu?.gameManager?.setCheat && Array.isArray(emu.cheats)){
    const index=emu.cheats.length;
    emu.cheats.push({desc:name,checked:false,code,is_permanent:true});
    activeCheats.add(name);
    try{ emu.gameManager.setCheat(index,1,code); }catch(e){ console.warn("Cheat personnalisé non appliqué:",e); }
  }
  document.getElementById("newCheatName").value="";
  document.getElementById("newCheatCode").value="";
  document.getElementById("cheatEditor").style.display="none";
  renderCheats();
};

/* Wrap the original launcher cleanly — no body/style corruption. */
const originalStartRomV13=startRom;
startRom=async function(file, allFiles){
  setHomeMode(false);
  window.__jarvisGbaCode='';
  setCheatDatabase([]);
  activeCheats.clear();
  updateCheatStatus(0,false);
  // Leave EJS_cheats populated: EmulatorJS reads this BEFORE the loader boots.
  const result=await originalStartRomV13(file, allFiles);
  setCheatDatabase(window.__jarvisGameCheats||[]);

  let attempts=0;
  const timer=setInterval(()=>{
    attempts++;
    if(window.EJS_emulator?.gameManager?.setCheat){
      clearInterval(timer);
      // Do not auto-enable cheats; just synchronize the database with EmulatorJS.
      // V101 : un code remis tout seul par EmulatorJS (coché lors d'une ancienne partie) est retiré.
      if(Array.isArray(window.EJS_emulator.cheats) && window.EJS_emulator.cheats.some(c=>c&&c.checked)){
        window.EJS_emulator.cheats.forEach(c=>{ if(c) c.checked=false; });
        try{ window.EJS_emulator.gameManager.resetCheat?.(); }catch(e){}
        logDiag('CHEATS','Codes de triche restés actifs d’une ancienne partie : désactivés','warn');
      }
      if(Array.isArray(window.EJS_emulator.cheats)){
        cheatDatabase.forEach((c,i)=>{
          if(!window.EJS_emulator.cheats[i]) window.EJS_emulator.cheats[i]={desc:c.name,checked:false,code:c.code,is_permanent:true};
        });
      }
      updateCheatStatus(0,false);
    }
    if(attempts>=80)clearInterval(timer);
  },250);

  return result;
};





