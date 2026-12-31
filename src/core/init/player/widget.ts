import {
  initWidget,
  checkPendingAction,
  updateWidget,
  updateWidgetPlayState,
  updateWidgetLyric,
  updateWidgetCollect,
  isCollectMusic,
} from '@/plugins/widget'
import playerState from '@/store/player/state'
import { addPlayHook } from '@/plugins/lyric'
import { setSendLyricTextEvent, onLyricLinePlay } from '@/utils/nativeModules/lyricDesktop'

export default () => {
  try {
    initWidget()
    void checkPendingAction()

    // 确保底层 Java 原生歌词驱动保持活动并发送事件
    if (typeof setSendLyricTextEvent === 'function') {
      void setSendLyricTextEvent(true)
    }

    const syncWidgetAll = async() => {
      try {
        const musicInfo = playerState.playMusicInfo.musicInfo
        if (!musicInfo) {
          void updateWidget({
            name: 'LX Music',
            singer: '落雪音乐',
            lyric: '落雪音乐，无拘无束',
            pic: '',
            isPlay: false,
            isCollect: false,
          })
          return
        }

        const raw = 'progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo
        const isCollect = await isCollectMusic(raw.id)
        const picUrl = raw.meta?.picUrl ?? (raw as any).pic ?? playerState.musicInfo.pic ?? ''

        void updateWidget({
          name: raw.name,
          singer: raw.singer,
          pic: picUrl,
          isPlay: playerState.isPlay,
          isCollect,
          lyric: playerState.lastLyric ?? '落雪音乐，无拘无束',
        })
      } catch (err) {
        console.warn('[Widget] syncWidgetAll error:', err)
      }
    }

    // 1. 歌曲切换时全量刷新小组件
    global.app_event.on('musicToggled', () => {
      void syncWidgetAll()
    })

    // 2. 播放状态切换时更新小组件播放/暂停按钮
    global.app_event.on('play', () => {
      void updateWidgetPlayState(true)
    })
    global.app_event.on('pause', () => {
      void updateWidgetPlayState(false)
    })
    global.app_event.on('stop', () => {
      void updateWidgetPlayState(false)
    })

    // 3. 实时单行歌词滚动监听（JS 层 hook）
    addPlayHook((line: number, text: string) => {
      if (text && text.trim().length > 0) {
        void updateWidgetLyric(text.trim())
      }
    })

    // 4. 原生歌词驱动事件监听（Java 层 hook，解决后台运行歌词不刷新的问题）
    if (typeof onLyricLinePlay === 'function') {
      onLyricLinePlay(({ text }) => {
        if (text && text.trim().length > 0) {
          void updateWidgetLyric(text.trim())
        }
      })
    }

    // 5. 收藏列表变化时更新小组件红心状态
    global.app_event.on('myListMusicUpdate', async() => {
      try {
        const musicInfo = playerState.playMusicInfo.musicInfo
        if (musicInfo) {
          const raw = 'progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo
          const isCollect = await isCollectMusic(raw.id)
          void updateWidgetCollect(isCollect)
        }
      } catch (err) {
        console.warn('[Widget] myListMusicUpdate error:', err)
      }
    })

    // 启动时初始化同步一次
    void syncWidgetAll()
  } catch (err) {
    console.warn('[Widget] init widget failed:', err)
  }
}
