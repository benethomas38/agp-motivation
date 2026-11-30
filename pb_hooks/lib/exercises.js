// Bibliothèque initiale (insérée par la migration).
// Format : Nom | groupe musculaire | matériel | suivi | paliers de progression (séparés par ">")
// Suivi : weight = séries × reps × kg, reps = répétitions, time = maintien en secondes, skill = palier + reps/secondes
const RAW = `
Développé couché|pectoraux|barre|weight
Développé incliné barre|pectoraux|barre|weight
Développé décliné barre|pectoraux|barre|weight
Développé couché haltères|pectoraux|halteres|weight
Développé incliné haltères|pectoraux|halteres|weight
Écarté haltères|pectoraux|halteres|weight
Pull-over haltère|pectoraux|halteres|weight
Presse pectorale|pectoraux|machine|weight
Butterfly (pec deck)|pectoraux|machine|weight
Écarté à la poulie vis-à-vis|pectoraux|poulie|weight
Écarté poulie basse|pectoraux|poulie|weight
Pompes|pectoraux|poids-du-corps|reps
Pompes inclinées (mains surélevées)|pectoraux|poids-du-corps|reps
Pompes déclinées (pieds surélevés)|pectoraux|poids-du-corps|reps
Pompes diamant|triceps|poids-du-corps|reps
Pompes larges|pectoraux|poids-du-corps|reps
Pompes archer|pectoraux|poids-du-corps|reps
Pompes explosives (claquées)|pectoraux|poids-du-corps|reps
Pompes sur une main|pectoraux|poids-du-corps|skill|Mains surélevées>Archer>Négative une main>Une main complète
Pompes pseudo-planche|pectoraux|poids-du-corps|reps
Dips aux barres parallèles|pectoraux|poids-du-corps|reps
Dips lestés|pectoraux|poids-du-corps|weight
Dips anneaux|pectoraux|poids-du-corps|reps
Pompes avec élastique|pectoraux|elastique|reps
Écarté avec élastique|pectoraux|elastique|reps
Soulevé de terre|dos|barre|weight
Rowing barre|dos|barre|weight
Rowing Pendlay|dos|barre|weight
Rowing T-bar|dos|barre|weight
Rowing haltère un bras|dos|halteres|weight
Rowing haltères buste penché|dos|halteres|weight
Tirage vertical|dos|poulie|weight
Tirage vertical prise serrée|dos|poulie|weight
Tirage horizontal assis|dos|poulie|weight
Pull-over à la poulie|dos|poulie|weight
Rowing machine|dos|machine|weight
Tractions pronation|dos|poids-du-corps|reps
Tractions supination (chin-up)|biceps|poids-du-corps|reps
Tractions prise neutre|dos|poids-du-corps|reps
Tractions lestées|dos|poids-du-corps|weight
Tractions larges|dos|poids-du-corps|reps
Tractions archer|dos|poids-du-corps|reps
Traction une main|dos|poids-du-corps|skill|Archer>Assistée doigts>Négative une main>Une main complète
Tractions explosives (poitrine à la barre)|dos|poids-du-corps|reps
Rowing inversé (australien)|dos|poids-du-corps|reps
Rowing anneaux|dos|poids-du-corps|reps
Front lever|dos|poids-du-corps|skill|Tuck>Tuck avancé>Une jambe>Straddle>Complet
Front lever rows|dos|poids-du-corps|skill|Tuck>Tuck avancé>Une jambe>Straddle>Complet
Back lever|dos|poids-du-corps|skill|Skin the cat>Tuck>Tuck avancé>Straddle>Complet
Suspension passive (dead hang)|avant-bras|poids-du-corps|time
Scapula pull-ups|dos|poids-du-corps|reps
Superman|dos|poids-du-corps|reps
Extensions lombaires|dos|machine|reps
Tirage élastique|dos|elastique|reps
Tractions assistées élastique|dos|elastique|reps
Rowing kettlebell|dos|kettlebell|weight
Développé militaire|epaules|barre|weight
Push press|epaules|barre|weight
Développé haltères assis|epaules|halteres|weight
Développé Arnold|epaules|halteres|weight
Élévations latérales|epaules|halteres|weight
Élévations frontales|epaules|halteres|weight
Oiseau (élévations buste penché)|epaules|halteres|weight
Rowing menton|epaules|barre|weight
Face pull|epaules|poulie|weight
Élévations latérales poulie|epaules|poulie|weight
Développé épaules machine|epaules|machine|weight
Reverse fly machine|epaules|machine|weight
Pompes piquées (pike push-ups)|epaules|poids-du-corps|reps
Pompes en équilibre contre le mur|epaules|poids-du-corps|reps
Handstand contre le mur|epaules|poids-du-corps|time
Handstand libre|epaules|poids-du-corps|skill|Dos au mur>Ventre au mur>Kick-up>Libre 10 s>Libre 30 s>Libre 60 s
Handstand push-up|epaules|poids-du-corps|skill|Pike surélevé>Contre le mur partiel>Contre le mur complet>Déficit>Libre
Planche|epaules|poids-du-corps|skill|Planche lean>Tuck>Tuck avancé>Straddle>Complète
Développé kettlebell|epaules|kettlebell|weight
Élévations latérales élastique|epaules|elastique|reps
Pull-apart élastique|epaules|elastique|reps
Shrugs barre|epaules|barre|weight
Shrugs haltères|epaules|halteres|weight
Curl barre|biceps|barre|weight
Curl barre EZ|biceps|barre|weight
Curl haltères|biceps|halteres|weight
Curl marteau|biceps|halteres|weight
Curl incliné haltères|biceps|halteres|weight
Curl concentré|biceps|halteres|weight
Curl pupitre|biceps|machine|weight
Curl poulie basse|biceps|poulie|weight
Curl élastique|biceps|elastique|reps
Curl anneaux (poids du corps)|biceps|poids-du-corps|reps
Développé couché prise serrée|triceps|barre|weight
Barre au front|triceps|barre|weight
Extension triceps haltère au-dessus de la tête|triceps|halteres|weight
Kickback haltère|triceps|halteres|weight
Extension triceps poulie haute|triceps|poulie|weight
Extension triceps corde|triceps|poulie|weight
Dips machine|triceps|machine|weight
Dips sur banc|triceps|poids-du-corps|reps
Extensions triceps au sol (tiger bend)|triceps|poids-du-corps|reps
Extension triceps élastique|triceps|elastique|reps
Curl poignets|avant-bras|barre|weight
Curl poignets inversé|avant-bras|barre|weight
Farmer walk|avant-bras|halteres|time
Suspension une main|avant-bras|poids-du-corps|time
Suspension serviette|avant-bras|poids-du-corps|time
Rouleau à poignets|avant-bras|machine|reps
Pince (plate pinch)|avant-bras|machine|time
Gainage planche|abdos|poids-du-corps|time
Gainage latéral|abdos|poids-du-corps|time
Hollow body hold|abdos|poids-du-corps|time
Crunch|abdos|poids-du-corps|reps
Relevés de jambes suspendu|abdos|poids-du-corps|reps
Toes to bar|abdos|poids-du-corps|reps
Relevés de genoux suspendu|abdos|poids-du-corps|reps
L-sit|abdos|poids-du-corps|skill|Tuck>Une jambe>L-sit complet>V-sit
Dragon flag|abdos|poids-du-corps|skill|Tuck>Une jambe>Straddle>Complet
Ab wheel (roulette)|abdos|machine|reps
Mountain climbers|abdos|poids-du-corps|reps
Russian twist|abdos|poids-du-corps|reps
Dead bug|abdos|poids-du-corps|reps
Crunch à la poulie|abdos|poulie|weight
Pallof press|abdos|poulie|weight
Windshield wipers|abdos|poids-du-corps|reps
Bird dog|abdos|poids-du-corps|reps
Squat arrière|quadriceps|barre|weight
Squat avant|quadriceps|barre|weight
Squat goblet|quadriceps|kettlebell|weight
Squat bulgare|quadriceps|halteres|weight
Fentes avant haltères|quadriceps|halteres|weight
Fentes marchées|quadriceps|halteres|weight
Presse à cuisses|quadriceps|machine|weight
Hack squat|quadriceps|machine|weight
Leg extension|quadriceps|machine|weight
Squat au poids du corps|quadriceps|poids-du-corps|reps
Squat sauté|quadriceps|poids-du-corps|reps
Fentes au poids du corps|quadriceps|poids-du-corps|reps
Fentes sautées|quadriceps|poids-du-corps|reps
Pistol squat|quadriceps|poids-du-corps|skill|Sur box>Assisté>Négatif>Complet>Lesté
Shrimp squat|quadriceps|poids-du-corps|skill|Assisté>Genou au sol>Complet>Avancé
Chaise (wall sit)|quadriceps|poids-du-corps|time
Sissy squat|quadriceps|poids-du-corps|reps
Step-up sur box|quadriceps|halteres|weight
Cossack squat|quadriceps|poids-du-corps|reps
Squat élastique|quadriceps|elastique|reps
Soulevé de terre roumain|ischios|barre|weight
Soulevé de terre jambes tendues|ischios|barre|weight
Soulevé de terre roumain haltères|ischios|halteres|weight
Leg curl allongé|ischios|machine|weight
Leg curl assis|ischios|machine|weight
Good morning|ischios|barre|weight
Nordic curl|ischios|poids-du-corps|skill|Négatif partiel>Négatif complet>Assisté élastique>Complet
Leg curl glissé (sliders)|ischios|poids-du-corps|reps
Kettlebell swing|ischios|kettlebell|weight
Leg curl élastique|ischios|elastique|reps
Hip thrust barre|fessiers|barre|weight
Hip thrust machine|fessiers|machine|weight
Pont fessier|fessiers|poids-du-corps|reps
Pont fessier une jambe|fessiers|poids-du-corps|reps
Kickback fessier poulie|fessiers|poulie|weight
Abduction machine|fessiers|machine|weight
Marche latérale élastique|fessiers|elastique|reps
Soulevé de terre sumo|fessiers|barre|weight
Mollets debout machine|mollets|machine|weight
Mollets assis|mollets|machine|weight
Mollets à la presse|mollets|machine|weight
Mollets debout haltères|mollets|halteres|weight
Mollets une jambe sur marche|mollets|poids-du-corps|reps
Sauts à la corde|mollets|poids-du-corps|time
Pogo jumps|mollets|poids-du-corps|reps
Burpees|corps-entier|poids-du-corps|reps
Muscle-up barre|corps-entier|poids-du-corps|skill|Tractions explosives>Négatif>Kipping>Strict>Lent
Muscle-up anneaux|corps-entier|poids-du-corps|skill|Faux grip>Transition basse>Kipping>Strict
Box jumps|corps-entier|poids-du-corps|reps
Broad jump (saut en longueur)|corps-entier|poids-du-corps|reps
Saut de précision|corps-entier|poids-du-corps|reps
Tuck jumps|corps-entier|poids-du-corps|reps
Depth jumps|corps-entier|poids-du-corps|reps
Saut de chat (cat leap)|corps-entier|poids-du-corps|reps
Passe-muraille (wall run)|corps-entier|poids-du-corps|reps
Quadrupédie|corps-entier|poids-du-corps|time
Bear crawl|corps-entier|poids-du-corps|time
Planche to push-up|corps-entier|poids-du-corps|reps
Human flag|corps-entier|poids-du-corps|skill|Tuck>Straddle>Une jambe>Complet
Thruster|corps-entier|barre|weight
Épaulé (power clean)|corps-entier|barre|weight
Arraché (snatch)|corps-entier|barre|weight
Épaulé-jeté|corps-entier|barre|weight
Turkish get-up|corps-entier|kettlebell|weight
Kettlebell clean & press|corps-entier|kettlebell|weight
Snatch kettlebell|corps-entier|kettlebell|weight
Man maker|corps-entier|halteres|weight
Sled push|corps-entier|machine|time
Rameur|corps-entier|machine|time
Assault bike|corps-entier|machine|time
Battle rope|corps-entier|machine|time
Sprint|corps-entier|poids-du-corps|time
Course à pied|corps-entier|poids-du-corps|time
`;

module.exports = RAW.trim().split("\n").map(function (line) {
  const p = line.split("|");
  return { name: p[0], muscle: p[1], equipment: p[2], tracking: p[3], steps: p[4] ? p[4].split(">") : [] };
});
