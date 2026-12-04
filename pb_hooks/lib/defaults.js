// Valeurs de départ insérées en base par la migration (collection "config").
// Ensuite tout se modifie depuis l'écran Admin de l'appli : ce fichier ne sert plus.
module.exports = {
  xp: {
    base: 20,
    rpeBands: [
      { max: 3, label: "Facile", coef: 0.8 },
      { max: 6, label: "Modérée", coef: 1 },
      { max: 8, label: "Difficile", coef: 1.2 },
      { max: 10, label: "Extrême", coef: 1.4 }
    ],
    perSet: 2,
    setsCap: 40,
    prBonus: 30,
    weeklyGoalBonus: 100,
    weeklyGoalPerSession: 35,
    streakStep: 0.1,
    streakCap: 0.3,
    dailyLimit: 2,
    maxDuration: 180,
    effortHalfAfter: 60,
    backdateHours: 48,
    comebackBonus: 25,
    comebackDays: 6,
    surpriseChance: 0.12,
    surpriseBonus: 30,
    goalBonus: 80,
    challengeDayXp: 10,
    challengeBonus: 60,
    challengeJokersPerWeek: 1,
    duelWinBonus: 60
  },
  levels: {
    base: 100,
    exponent: 1.5,
    titles: [
      { from: 1, title: "Recrue" },
      { from: 3, title: "Habitué·e" },
      { from: 5, title: "Assidu·e" },
      { from: 8, title: "Traceur·se" },
      { from: 12, title: "Machine" },
      { from: 16, title: "Titan" },
      { from: 20, title: "Légende" },
      { from: 30, title: "Mythe" }
    ]
  },
  goal: { min: 2, max: 6, default: 3 },
  contest: { ratio: 0.5 },
  photos: { retentionDays: 7 },
  library: {
    muscles: [
      { key: "pectoraux", label: "Pectoraux" }, { key: "dos", label: "Dos" }, { key: "epaules", label: "Épaules" },
      { key: "biceps", label: "Biceps" }, { key: "triceps", label: "Triceps" }, { key: "avant-bras", label: "Avant-bras" },
      { key: "abdos", label: "Abdos & gainage" }, { key: "quadriceps", label: "Quadriceps" }, { key: "ischios", label: "Ischios" },
      { key: "fessiers", label: "Fessiers" }, { key: "mollets", label: "Mollets" }, { key: "corps-entier", label: "Corps entier" }
    ],
    equipment: [
      { key: "barre", label: "Barre" }, { key: "halteres", label: "Haltères" }, { key: "machine", label: "Machine" },
      { key: "poulie", label: "Poulie" }, { key: "kettlebell", label: "Kettlebell" },
      { key: "poids-du-corps", label: "Poids du corps" }, { key: "elastique", label: "Élastique" }
    ]
  },
  access: { inviteCode: "" },
  // Badges : type = sessions, minutes, streak (semaines réussies d'affilée), records, level, early (séances
  // avant l'heure "param"), late (après l'heure "param"), goals, challenges, duels, weeklyGoals, comebacks.
  badges: [
    { key: "first", icon: "👟", name: "Premier pas", description: "Valider sa première séance", type: "sessions", value: 1, param: 0, xp: 20 },
    { key: "early", icon: "🌅", name: "Lève-tôt", description: "Une séance validée avant 8 h", type: "early", value: 1, param: 8, xp: 20 },
    { key: "night", icon: "🌙", name: "Oiseau de nuit", description: "Une séance validée après 22 h", type: "late", value: 1, param: 22, xp: 20 },
    { key: "pr1", icon: "📈", name: "Premier record", description: "Battre un record perso", type: "records", value: 1, param: 0, xp: 20 },
    { key: "pr10", icon: "🚀", name: "Collectionneur", description: "10 exercices avec un record", type: "records", value: 10, param: 0, xp: 60 },
    { key: "s25", icon: "🧱", name: "Fondations", description: "25 séances", type: "sessions", value: 25, param: 0, xp: 50 },
    { key: "s100", icon: "🏛️", name: "Centurion", description: "100 séances", type: "sessions", value: 100, param: 0, xp: 150 },
    { key: "h50", icon: "⏱️", name: "50 heures", description: "50 heures d'entraînement", type: "minutes", value: 3000, param: 0, xp: 80 },
    { key: "w4", icon: "🔗", name: "Un mois carré", description: "4 semaines réussies d'affilée", type: "streak", value: 4, param: 0, xp: 60 },
    { key: "w10", icon: "🔥", name: "10 semaines d'affilée", description: "10 semaines réussies d'affilée", type: "streak", value: 10, param: 0, xp: 150 },
    { key: "lv10", icon: "⭐", name: "Niveau 10", description: "Atteindre le niveau 10", type: "level", value: 10, param: 0, xp: 0 },
    { key: "goal1", icon: "🎯", name: "Objectif tenu", description: "Réussir un objectif perso", type: "goals", value: 1, param: 0, xp: 30 },
    { key: "ch1", icon: "🤝", name: "Esprit d'équipe", description: "Terminer un défi commun", type: "challenges", value: 1, param: 0, xp: 30 },
    { key: "duel1", icon: "⚔️", name: "Duelliste", description: "Gagner un duel", type: "duels", value: 1, param: 0, xp: 30 },
    { key: "back", icon: "🔄", name: "Le retour", description: "Revenir après une pause", type: "comebacks", value: 1, param: 0, xp: 20 }
  ],
  forfeits: [
    "Payer le café à tout le monde",
    "Choisir la musique de la prochaine séance… pour les autres",
    "Faire 20 burpees devant le groupe",
    "Porter le sac de matos à la prochaine sortie",
    "Envoyer une photo de son meilleur échauffement",
    "Ramener les croissants"
  ],
  // Rappels (jours : 0 = lundi … 6 = dimanche ; heures de Paris)
  schedule: {
    reminderDays: [0, 1, 2, 3, 4],
    reminderTime: "18:00",
    saturdayTime: "18:00",
    dangerTime: "12:00",
    recapTime: "20:00"
  },
  habit: { weeks: 10 },
  texts: {
    tagline: "On s'entraîne ensemble, on progresse chacun.",
    cheers: [
      "Une séance de plus, c'est toujours ça de pris.",
      "Le meilleur entraînement, c'est celui qu'on fait.",
      "Pas besoin d'être le premier, juste d'être là.",
      "Petit pas aujourd'hui, grand saut demain."
    ],
    goalDone: "Objectif de la semaine atteint, bravo !",
    goalLeft: "Encore {n} séance(s) pour boucler ta semaine.",
    emptyWeek: "Personne n'a encore ouvert le bal cette semaine.",
    reminder: "C'est l'heure de ta séance. Même courte, elle compte.",
    saturday: "Il te reste {n} séance(s) pour boucler ta semaine. Le week-end est à toi.",
    danger: "Ton objectif de la semaine devient serré : {n} séance(s) à caser.",
    habit: "Il faut environ 10 semaines pour qu'une habitude devienne automatique."
  }
};
