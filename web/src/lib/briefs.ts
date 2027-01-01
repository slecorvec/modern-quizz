import type { MiniGame } from '../../../shared/minigames.ts'
import type { TeamRule } from '../../../shared/programme.ts'
import type { Kind, Lang } from '../../../shared/types.ts'

interface Briefs {
  kinds: Record<Kind, string>
  games: Record<MiniGame, string>
  teams: Record<TeamRule, string>
}

/** The rules in a few words, for the programme of the game: all of them are on one screen. */
export const briefs: Record<Lang, Briefs> = {
  fr: {
    kinds: {
      risk: '2 choix, 4 choix ou réponse libre : plus de risque, plus de points.',
      truefalse: 'Vrai ou faux ?',
      hints: 'Quatre indices, un seul essai. Plus tôt, plus de points.',
      estimate: 'Un nombre à deviner : au plus proche.',
      timeline: 'Cinq éléments à remettre dans l’ordre.',
      music: 'Une musique à reconnaître.',
      film: 'Un film à reconnaître à son extrait.',
      year: 'L’année de la chanson : au plus proche.',
      witness: 'Un extrait coupé : que se passe-t-il après ?',
      list: 'Cinq bonnes réponses, un intrus à éviter.',
      pair: 'L’un, l’autre ou les deux ?',
      chain: 'Retenir les questions, puis répondre dans l’ordre.',
      picture: 'Une image se dévoile. Plus tôt, plus de points.',
      videogame: 'Un jeu vidéo à reconnaître.',
      flags: 'Drapeaux et pays, en peu de temps.',
      sudoku: 'Une petite grille à remplir.',
      letters: 'Une lettre, cinq catégories, un mot pour chacune.',
      ladder: 'De plus en plus dur : s’arrêter ou tout risquer.',
    },
    games: {
      sequence: 'Trouver la suite.',
      odd: 'Toucher la case différente.',
      stroop: 'La couleur, pas le mot.',
      sums: 'Calculer vite.',
      count: 'Compter les formes.',
      positions: 'Retenir les cases allumées.',
      simon: 'Répéter les lumières.',
      rotation: 'Retrouver la forme tournée.',
      difference: 'Trouver la case qui a changé.',
      sudoku: 'Remplir la petite grille.',
    },
    teams: {
      vote: 'Équipe : vote à la majorité.',
      words: 'Équipe : les meilleurs mots.',
      best: 'Équipe : le meilleur résultat.',
      lowered: 'Équipe : la meilleure réponse, −{n} % par erreur.',
    },
  },
  en: {
    kinds: {
      risk: '2 choices, 4 choices or a free answer: more risk, more points.',
      truefalse: 'True or false?',
      hints: 'Four hints, a single try. Sooner, more points.',
      estimate: 'A number to guess: the closest wins most.',
      timeline: 'Five items to put in order.',
      music: 'Some music to recognise.',
      film: 'A film to recognise from an excerpt.',
      year: 'The year of the song: the closest wins most.',
      witness: 'A scene is cut: what happens next?',
      list: 'Five right answers, one intruder to avoid.',
      pair: 'One, the other or both?',
      chain: 'Remember the questions, then answer in order.',
      picture: 'A picture clears up. Sooner, more points.',
      videogame: 'A video game to recognise.',
      flags: 'Flags and countries, in little time.',
      sudoku: 'A small grid to fill.',
      letters: 'One letter, five categories, a word for each.',
      ladder: 'Harder and harder: stop, or risk it all.',
    },
    games: {
      sequence: 'Find what comes next.',
      odd: 'Tap the different cell.',
      stroop: 'The colour, not the word.',
      sums: 'Add up quickly.',
      count: 'Count the shapes.',
      positions: 'Remember the lit cells.',
      simon: 'Repeat the lights.',
      rotation: 'Find the shape, turned.',
      difference: 'Find the cell that changed.',
      sudoku: 'Fill the small grid.',
    },
    teams: {
      vote: 'Team: majority vote.',
      words: 'Team: the best words.',
      best: 'Team: the best result.',
      lowered: 'Team: the best answer, −{n}% per mistake.',
    },
  },
}
