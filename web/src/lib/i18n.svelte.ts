import type { ErrorCode, FlagReason } from '../../../shared/messages.ts'
import type { Difficulty, Kind, Lang } from '../../../shared/types.ts'

const fr = {
  tagline: 'Le quiz qui se joue ensemble, chacun sur son téléphone.',
  gameCode: 'Code de la partie',
  createGame: 'Créer une partie',
  joinGame: 'Rejoindre une partie',
  join: 'Rejoindre',
  backTo: 'Revenir à ma partie {code}',
  home: 'Accueil',
  nickname: 'Ton pseudo',
  nicknameHint: '16 caractères au plus',
  play: 'Jouer',
  joinLate: 'La partie a commencé : tu joueras seul·e, en partant de zéro.',
  haveCode: 'J’ai un code de secours',
  recoveryCode: 'Code de secours',
  recoveryHelp: 'Garde ce code : il te rend ta place sur un autre téléphone.',
  recover: 'Reprendre ma place',
  back: 'Retour',
  close: 'Fermer',
  menu: 'Menu',
  language: 'Langue',
  connecting: 'Connexion…',
  reconnecting: 'Connexion perdue, on réessaie…',
  youAreIn: 'C’est bon, {nick} !',
  waitStart: 'La partie va bientôt commencer.',
  round: 'Manche {n}/{total}',
  question: 'Question {n}/{total}',
  questionShort: '{n}/{total}',
  double: 'Points doublés',
  getReady: 'Prépare-toi…',
  chooseRisk: 'Choisis ton risque',
  two: '2 choix',
  four: '4 choix',
  typed: 'Réponse libre',
  points: '{n} points',
  pointsShort: '{n} pts',
  pass: 'Passer',
  send: 'Envoyer',
  yourAnswer: 'Ta réponse',
  true: 'Vrai',
  false: 'Faux',
  hint: 'Indice {n}',
  worth: 'Vaut {n} points',
  sent: 'Réponse envoyée',
  passed: 'Tu passes',
  waitOthers: 'On attend les autres.',
  nextOne: 'Tu joues dès la prochaine question.',
  right: 'Bonne réponse',
  close_: 'Presque parfait',
  wrong: 'Raté',
  none: 'Pas de réponse',
  goodAnswer: 'La bonne réponse',
  iWasRight: 'J’avais raison',
  claimSent: 'Demande envoyée',
  claimRefused: 'Demande refusée',
  claimAccepted: 'Réponse acceptée après coup',
  rank: '{n}e',
  rank1: '1er',
  yourScore: 'Ton score',
  chooseTheme: 'Tu es dernier : choisis le prochain thème',
  someoneChooses: '{nick} choisit le prochain thème',
  chooseThemeTeam: 'Votre équipe est dernière : choisissez le prochain thème',
  nextTheme: 'Prochain thème',
  team: 'Équipe',
  teams: '{n} équipes',
  team1: '1 équipe',
  teamGame: 'Jouer en équipes',
  teamHelp: 'De 2 à {n} joueurs. Sans équipe, tu joues seul·e.',
  teamName: 'Nom de l’équipe',
  createTeam: 'Créer l’équipe',
  joinTeam: 'Rejoindre',
  leaveTeam: 'Quitter l’équipe',
  teamFull: 'Complète',
  alone: 'Sans équipe',
  noTeam: 'Aucune équipe : crée la première.',
  yourTeamScore: '{points} pour l’équipe',
  nextRound: 'Prochaine manche',
  paused: 'Pause',
  pausedAuto: 'Pause : plus personne n’est connecté.',
  resumeIn: 'Reprise dans {n}',
  ranking: 'Classement',
  podium: 'Podium',
  finalRank: 'Tu finis {rank}',
  thanks: 'Merci d’avoir joué !',
  gameClosed: 'La partie est terminée.',
  // Main screen
  scan: 'Scanne pour jouer',
  orType: 'ou ouvre',
  players: '{n} joueurs',
  player1: '1 joueur',
  noPlayer: 'Personne pour l’instant : scannez le code.',
  start: 'Lancer la partie',
  onPhones: 'Les choix sont sur vos téléphones',
  answered: '{n}/{total} réponses',
  typedAnswers: 'Réponses libres',
  silent: '{n} sans réponse',
  pause: 'Pause',
  resume: 'Reprendre',
  next: 'Suivant',
  skip: 'Annuler la question',
  flag: 'À revoir',
  flagTitle: 'Signaler la question précédente',
  flagDone: 'Signalée',
  flagWhy: 'Pourquoi ? (facultatif)',
  sound: 'Son',
  soundOn: 'Son activé',
  soundOff: 'Son coupé',
  managePlayers: 'Joueurs',
  stop: 'Arrêter',
  stopSure: 'Arrêter la partie et passer au podium ?',
  closeGame: 'Fermer la partie',
  closeSure: 'Fermer la partie ? Les téléphones seront déconnectés.',
  confirm: 'Oui',
  cancel: 'Non',
  claims: 'Demandes « j’avais raison »',
  accept: 'Accepter',
  refuse: 'Refuser',
  rename: 'Renommer',
  remove: 'Retirer',
  away: 'absent',
  // Setup
  newGame: 'Nouvelle partie',
  tooMany: 'Trop de parties en ce moment. Réessaie plus tard.',
  noMemory: 'Ce navigateur refuse de garder des données : il ne pourrait pas animer la partie. Autorise-les pour ce site, ou quitte la navigation privée.',
  rounds: 'Nombre de manches',
  kinds: 'Types de manches',
  themes: 'Thèmes',
  all: 'Tous',
  noneOf: 'Aucun',
  difficulty: 'Difficulté',
  questionLang: 'Langue des questions',
  packs: 'Packs de questions',
  lastDouble: 'Dernière manche doublée',
  duration: 'Environ {n} min',
  create: 'Créer la partie',
  notEnough: 'Pas assez de questions pour ces réglages.',
  fewThemes: '{n} thèmes',
  oneTheme: '1 thème',
  questionsCount: '{n} questions',
  failed: 'Le serveur ne répond pas. Réessaie.',
}
type Key = keyof typeof fr

const en: Record<Key, string> = {
  tagline: 'The quiz you play together, each on your own phone.',
  gameCode: 'Game code',
  createGame: 'Create a game',
  joinGame: 'Join a game',
  join: 'Join',
  backTo: 'Back to my game {code}',
  home: 'Home',
  nickname: 'Your nickname',
  nicknameHint: '16 characters at most',
  play: 'Play',
  joinLate: 'The game has started: you will play alone, from zero.',
  haveCode: 'I have a recovery code',
  recoveryCode: 'Recovery code',
  recoveryHelp: 'Keep this code: it gives you your place back on another phone.',
  recover: 'Take my place back',
  back: 'Back',
  close: 'Close',
  menu: 'Menu',
  language: 'Language',
  connecting: 'Connecting…',
  reconnecting: 'Connection lost, trying again…',
  youAreIn: 'You are in, {nick}!',
  waitStart: 'The game will start soon.',
  round: 'Round {n}/{total}',
  question: 'Question {n}/{total}',
  questionShort: '{n}/{total}',
  double: 'Double points',
  getReady: 'Get ready…',
  chooseRisk: 'Choose your risk',
  two: '2 choices',
  four: '4 choices',
  typed: 'Free answer',
  points: '{n} points',
  pointsShort: '{n} pts',
  pass: 'Pass',
  send: 'Send',
  yourAnswer: 'Your answer',
  true: 'True',
  false: 'False',
  hint: 'Hint {n}',
  worth: 'Worth {n} points',
  sent: 'Answer sent',
  passed: 'You passed',
  waitOthers: 'Waiting for the others.',
  nextOne: 'You play from the next question.',
  right: 'Right answer',
  close_: 'Nearly perfect',
  wrong: 'Wrong',
  none: 'No answer',
  goodAnswer: 'The right answer',
  iWasRight: 'I was right',
  claimSent: 'Request sent',
  claimRefused: 'Request declined',
  claimAccepted: 'Accepted afterwards',
  rank: 'No. {n}',
  rank1: 'No. 1',
  yourScore: 'Your score',
  chooseTheme: 'You are last: choose the next theme',
  someoneChooses: '{nick} chooses the next theme',
  chooseThemeTeam: 'Your team is last: choose the next theme',
  nextTheme: 'Next theme',
  team: 'Team',
  teams: '{n} teams',
  team1: '1 team',
  teamGame: 'Play in teams',
  teamHelp: '2 to {n} players. Without a team, you play alone.',
  teamName: 'Team name',
  createTeam: 'Create the team',
  joinTeam: 'Join',
  leaveTeam: 'Leave the team',
  teamFull: 'Full',
  alone: 'Without a team',
  noTeam: 'No team yet: create the first one.',
  yourTeamScore: '{points} for the team',
  nextRound: 'Next round',
  paused: 'Paused',
  pausedAuto: 'Paused: nobody is connected any more.',
  resumeIn: 'Back in {n}',
  ranking: 'Ranking',
  podium: 'Podium',
  finalRank: 'You finish {rank}',
  thanks: 'Thank you for playing!',
  gameClosed: 'The game is over.',
  scan: 'Scan to play',
  orType: 'or open',
  players: '{n} players',
  player1: '1 player',
  noPlayer: 'Nobody yet: scan the code.',
  start: 'Start the game',
  onPhones: 'The choices are on your phones',
  answered: '{n}/{total} answers',
  typedAnswers: 'Free answers',
  silent: '{n} without an answer',
  pause: 'Pause',
  resume: 'Resume',
  next: 'Next',
  skip: 'Cancel the question',
  flag: 'To review',
  flagTitle: 'Flag the previous question',
  flagDone: 'Flagged',
  flagWhy: 'Why? (optional)',
  sound: 'Sound',
  soundOn: 'Sound on',
  soundOff: 'Sound off',
  managePlayers: 'Players',
  stop: 'Stop',
  stopSure: 'Stop the game and go to the podium?',
  closeGame: 'Close the game',
  closeSure: 'Close the game? The phones will be disconnected.',
  confirm: 'Yes',
  cancel: 'No',
  claims: '“I was right” requests',
  accept: 'Accept',
  refuse: 'Refuse',
  rename: 'Rename',
  remove: 'Remove',
  away: 'away',
  newGame: 'New game',
  tooMany: 'Too many games for now. Try again later.',
  noMemory: 'This browser refuses to keep data, so it could not run the game. Allow it for this site, or leave private browsing.',
  rounds: 'Number of rounds',
  kinds: 'Kinds of rounds',
  themes: 'Themes',
  all: 'All',
  noneOf: 'None',
  difficulty: 'Difficulty',
  questionLang: 'Language of the questions',
  packs: 'Question packs',
  lastDouble: 'Last round counts double',
  duration: 'About {n} min',
  create: 'Create the game',
  notEnough: 'Not enough questions for these settings.',
  fewThemes: '{n} themes',
  oneTheme: '1 theme',
  questionsCount: '{n} questions',
  failed: 'The server does not answer. Try again.',
}

interface Named {
  kinds: Record<Kind, { name: string; rule: string }>
  difficulties: Record<Difficulty, string>
  langs: Record<Lang, string>
  errors: Record<ErrorCode, string>
  reasons: Record<FlagReason, string>
}

const named: Record<Lang, Named> = {
  fr: {
    kinds: {
      risk: {
        name: 'Tout le monde veut prendre sa place',
        rule: 'Duo, carré ou cash : 2 choix, 4 choix ou réponse libre. Plus c’est risqué, plus ça rapporte.',
      },
      truefalse: { name: 'Vrai ou faux', rule: 'Une affirmation, dix secondes : vrai ou faux ?' },
      hints: {
        name: 'Questions pour un champion',
        rule: 'Quatre indices, un seul essai. Plus tu réponds tôt, plus tu gagnes.',
      },
    },
    difficulties: { easy: 'Facile', normal: 'Normale', hard: 'Difficile' },
    langs: { fr: 'Français', en: 'Anglais' },
    errors: {
      'no-game': 'Aucune partie avec ce code.',
      'not-admin': 'Cette partie a été créée dans un autre navigateur. Lui seul peut la piloter.',
      'bad-key': 'Ta place n’existe plus dans cette partie.',
      'bad-recovery': 'Ce code de secours n’existe pas.',
      'nick-taken': 'Ce pseudo est déjà pris.',
      'nick-invalid': 'Il faut entre 1 et 16 caractères.',
      full: 'La partie est complète.',
      'team-taken': 'Ce nom d’équipe est déjà pris.',
      'team-invalid': 'Il faut entre 1 et 16 caractères.',
      'team-full': 'Cette équipe est complète.',
      removed: 'Tu as été retiré de la partie.',
    },
    reasons: {
      wrong: 'Réponse fausse',
      ambiguous: 'Ambiguë',
      wording: 'Mal écrite',
      hard: 'Trop difficile',
      other: 'Autre',
    },
  },
  en: {
    kinds: {
      risk: {
        name: 'Choose your risk',
        rule: 'Two choices, four choices or a free answer: more risk, more points.',
      },
      truefalse: { name: 'True or false', rule: 'One statement, ten seconds: true or false?' },
      hints: {
        name: 'Going for Gold',
        rule: 'Four hints, a single try. The sooner you answer, the more you win.',
      },
    },
    difficulties: { easy: 'Easy', normal: 'Normal', hard: 'Hard' },
    langs: { fr: 'French', en: 'English' },
    errors: {
      'no-game': 'There is no game with this code.',
      'not-admin': 'This game was created in another browser. Only that one can run it.',
      'bad-key': 'Your place does not exist any more in this game.',
      'bad-recovery': 'This recovery code does not exist.',
      'nick-taken': 'This nickname is already taken.',
      'nick-invalid': 'Between 1 and 16 characters, please.',
      full: 'The game is full.',
      'team-taken': 'This team name is already taken.',
      'team-invalid': 'Between 1 and 16 characters, please.',
      'team-full': 'This team is full.',
      removed: 'You have been removed from the game.',
    },
    reasons: {
      wrong: 'Wrong answer',
      ambiguous: 'Ambiguous',
      wording: 'Badly written',
      hard: 'Too hard',
      other: 'Other',
    },
  },
}

const texts = { fr, en }

function read(name: string): string | null {
  try {
    return localStorage.getItem(name)
  } catch {
    return null // private browsing may refuse
  }
}
/** The key of a game, kept by the browser that created it. */
const admin = 'quiz.admin.'
export const adminKey = (code: string) => admin + code
/** The codes of the games that this browser created and that are still open. */
export function ownGames(): string[] {
  try {
    return Object.keys(localStorage)
      .filter((name) => name.startsWith(admin))
      .map((name) => name.slice(admin.length))
  } catch {
    return []
  }
}
export function remember(name: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(name)
    else localStorage.setItem(name, value)
  } catch {
    // The page still works, without memory.
  }
}
export const recall = read

const initial = read('quiz.lang') ?? navigator.language.slice(0, 2)

class I18n {
  lang = $state<Lang>(initial === 'fr' ? 'fr' : 'en')

  set(lang: Lang) {
    this.lang = lang
    remember('quiz.lang', lang)
  }
  get names() {
    return named[this.lang]
  }
}
export const i18n = new I18n()

export function t(key: Key, values: Record<string, string | number> = {}): string {
  return texts[i18n.lang][key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]))
}
export const ordinal = (n: number) => (n === 1 ? t('rank1') : t('rank', { n }))
