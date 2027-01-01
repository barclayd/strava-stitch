import { webContext } from '../data/runtime.ts'
import { messages, type Catalogue } from './messages.ts'
export const current = () => webContext()?.language ?? 'en'
export const dictionary = (): Catalogue | undefined => messages[current()]

export const imperial = () => !!webContext()?.imperial
