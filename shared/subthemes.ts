/** Sub-themes of a theme: docs/spec.md, "Sub-themes". */

/** What is in no sub-theme offered: the questions of a theme that has some others. */
export const rest = 'rest'

/** How the settings of a game name a sub-theme. */
export const subKey = (theme: string, sub: string) => `${theme}/${sub}`
