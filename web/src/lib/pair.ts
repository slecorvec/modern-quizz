import type { QuestionView } from '../../../shared/messages.ts'
import { t } from './i18n.svelte.ts'

/** The third answer of "this one, that one or both" is told in the language of the screen. */
export const choiceName = ({ kind, choices }: QuestionView, label: string): string =>
  kind === 'pair' && label === choices?.[2] ? t('bothOptions') : label
