import { NativeModules, NativeEventEmitter, Platform } from 'react-native'
import { togglePlay, playNext, playPrev, collectMusic, uncollectMusic } from '@/core/player/player'
import playerState from '@/store/player/state'
import { getListMusics } from '@/core/list'
import { LIST_IDS } from '@/config/constant'

const { WidgetModule } = NativeModules

let isEventInited = false

export interface WidgetData {
  name?: string
  singer?: string
  pic?: string
  isPlay?: boolean
  isCollect?: boolean
  lyric?: string
}

export const isCollectMusic = async(musicId: string): Promise<boolean> => {
  try {
    const list = await getListMusics(LIST_IDS.LOVE)
    return list.some(item => item.id === musicId)
  } catch {
    return false
  }
}

export const updateWidget = async(data: WidgetData) => {
  if (Platform.OS !== 'android' || !WidgetModule) return
  try {
    await WidgetModule.updateWidget(data)
  } catch (err) {
    console.warn('[Widget] updateWidget failed:', err)
  }
}

export const updateWidgetPlayState = async(isPlay: boolean) => {
  if (Platform.OS !== 'android' || !WidgetModule) return
  try {
    await WidgetModule.updatePlayState(isPlay)
  } catch (err) {
    console.warn('[Widget] updateWidgetPlayState failed:', err)
  }
}

export const updateWidgetLyric = async(lyric: string) => {
  if (Platform.OS !== 'android' || !WidgetModule) return
  try {
    await WidgetModule.updateLyric(lyric)
  } catch (err) {
    console.warn('[Widget] updateWidgetLyric failed:', err)
  }
}

export const updateWidgetCollect = async(isCollect: boolean) => {
  if (Platform.OS !== 'android' || !WidgetModule) return
  try {
    await WidgetModule.updateCollect(isCollect)
  } catch (err) {
    console.warn('[Widget] updateWidgetCollect failed:', err)
  }
}

export const initWidget = () => {
  if (Platform.OS !== 'android' || !WidgetModule || isEventInited) return
  isEventInited = true

  const eventEmitter = new NativeEventEmitter(WidgetModule)
  eventEmitter.addListener('onWidgetAction', async(action: string) => {
    switch (action) {
      case 'togglePlay':
        togglePlay()
        break
      case 'next':
        void playNext()
        break
      case 'prev':
        void playPrev()
        break
      case 'collect': {
        const musicInfo = playerState.playMusicInfo.musicInfo
        if (!musicInfo) break
        const rawInfo = 'progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo
        const isLove = await isCollectMusic(rawInfo.id)
        if (isLove) {
          uncollectMusic()
          void updateWidgetCollect(false)
        } else {
          collectMusic()
          void updateWidgetCollect(true)
        }
        break
      }
    }
  })
}

export const getPendingAction = async(): Promise<string | null> => {
  if (Platform.OS !== 'android' || !WidgetModule || typeof WidgetModule.getPendingAction !== 'function') return null
  try {
    return await WidgetModule.getPendingAction()
  } catch {
    return null
  }
}

export const checkPendingAction = async() => {
  const action = await getPendingAction()
  if (!action) return
  setTimeout(() => {
    switch (action) {
      case 'togglePlay':
        togglePlay()
        break
      case 'next':
        void playNext()
        break
      case 'prev':
        void playPrev()
        break
    }
    // 执行完挂起动作后，将窗口退回后台，保持手机停留在桌面
    setTimeout(() => {
      try {
        if (WidgetModule && typeof WidgetModule.moveAppToBack === 'function') {
          WidgetModule.moveAppToBack()
        }
      } catch (err) {
        console.warn('moveAppToBack error:', err)
      }
    }, 400)
  }, 500)
}
