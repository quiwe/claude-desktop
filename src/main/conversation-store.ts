import Store from 'electron-store'
import type { Conversation } from './types.js'

const store = new Store<{ conversations: Conversation[] }>({
  name: 'conversations',
  defaults: { conversations: [] },
})

export function getConversations(): Conversation[] {
  return store.get('conversations')
}

export function saveConversations(conversations: Conversation[]): void {
  store.set('conversations', conversations)
}
