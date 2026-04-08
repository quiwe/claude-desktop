import { useEffect } from 'react'
import { useStore } from './store/appStore'
import type { SystemMessage } from './types'
import Sidebar from './components/Sidebar'
import ChatPane from './components/ChatPane'
import SettingsModal from './components/SettingsModal'
import SkillPanel from './components/SkillPanel'

export default function App() {
  const { settings, setSettings, setConversations, addLog, setStatus, addSystemMessage, setActiveSkills, setAvailableSkills, setSkillSettings } = useStore()

  // Apply theme and font size changes
  useEffect(() => {
    document.documentElement.className = settings.theme === 'light' ? 'light' : 'dark'
    document.documentElement.style.fontSize = `${settings.fontSize}px`
  }, [settings.theme, settings.fontSize])

  // Initialize and subscribe to backend events
  useEffect(() => {
    const load = async () => {
      try {
        const [loadedSettings, convs, skillSettings] = await Promise.all([
          window.electronAPI.getSettings(),
          window.electronAPI.getConversations(),
          window.electronAPI.getSkillSettings(),
        ])
        setSettings(loadedSettings)
        setConversations(convs ?? [])
        setSkillSettings(skillSettings)
      } catch (e) {
        console.error('Failed to load data:', e)
      }
    }
    load()

    const unsubDelta = window.electronAPI.onAssistantDelta((content) => {
      useStore.getState().setCurrentContent(
        useStore.getState().currentContent + content,
      )
    })

    const unsubDone = window.electronAPI.onAssistantDone(() => {
      const { currentContent, activeId, isStreaming } = useStore.getState()
      if (activeId && isStreaming && currentContent) {
        useStore.getState().commitStreamingMessage(activeId, currentContent)
        const convs = useStore.getState().conversations
        window.electronAPI.saveConversations(convs)
      }
      useStore.getState().setStreaming(false)
      useStore.getState().clearCurrentContent()
    })

    const unsubError = window.electronAPI.onError((data) => {
      const { activeId, isStreaming, currentContent } = useStore.getState()

      // Show as system card
      const sysMsg: SystemMessage = {
        id: crypto.randomUUID(),
        type: 'error',
        message: data.message.length > 80 ? data.message.slice(0, 80) + '…' : data.message,
        detail: data.message.length > 80 ? data.message : undefined,
        timestamp: Date.now(),
      }
      addSystemMessage(sysMsg)

      // If streaming, append to the message in progress
      if (activeId && isStreaming) {
        const updatedContent = currentContent
          ? currentContent + `\n\n[请求错误] ${data.message}`
          : `[请求错误] ${data.message}`
        useStore.getState().commitStreamingMessage(activeId, updatedContent)
        const convs = useStore.getState().conversations
        window.electronAPI.saveConversations(convs)
      }
      useStore.getState().setStreaming(false)
      useStore.getState().clearCurrentContent()
    })

    const unsubStatus = window.electronAPI.onStatus((data) => {
      setStatus({ text: data.text, level: data.level as 'info' | 'warning' | 'error' })
    })

    const unsubLog = window.electronAPI.onLog((entry) => {
      addLog(entry)
    })

    const unsubSettings = window.electronAPI.onSettingsChanged((s) => {
      setSettings(s)
    })

    // Skills: load available skills and subscribe to active skill changes
    const loadSkills = async () => {
      try {
        const skills = await window.electronAPI.getAllSkills()
        setAvailableSkills(skills)
      } catch (e) {
        console.error('Failed to load skills:', e)
      }
    }
    loadSkills()

    const unsubActiveSkills = window.electronAPI.onActiveSkills((names) => {
      setActiveSkills(names)
    })

    return () => {
      unsubDelta()
      unsubDone()
      unsubError()
      unsubStatus()
      unsubLog()
      unsubSettings()
      unsubActiveSkills()
    }
  }, [])

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <ChatPane />
      <SettingsModal />
      <SkillPanel />
    </div>
  )
}
