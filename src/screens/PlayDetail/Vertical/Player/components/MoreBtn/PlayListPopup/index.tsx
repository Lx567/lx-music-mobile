import { forwardRef, useImperativeHandle, useRef, useState, useEffect, useMemo, useCallback } from 'react'
import { View, TouchableOpacity, FlatList } from 'react-native'
import Popup, { type PopupType, type PopupProps } from '@/components/common/Popup'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { usePlayMusicInfo } from '@/store/player/hook'
import playerState from '@/store/player/state'
import { getListMusicSync } from '@/utils/listManage'
import { removeListMusics } from '@/core/list'
import { playList } from '@/core/player/player'
import { removeTempPlayList, clearTempPlayeList } from '@/core/player/tempPlayList'
import { confirmDialog, toast, createStyle } from '@/utils/tools'
import { Icon } from '@/components/common/Icon'
import Text from '@/components/common/Text'
import Badge from '@/components/common/Badge'
import { MUSIC_TOGGLE_MODE, MUSIC_TOGGLE_MODE_LIST } from '@/config/constant'
import { scaleSizeH } from '@/utils/pixelRatio'

export interface PlayListPopupType {
  show: () => void
}

const ITEM_HEIGHT = scaleSizeH(48)

export default forwardRef<PlayListPopupType, Omit<PopupProps, 'children'>>((props, ref) => {
  const [visible, setVisible] = useState(false)
  const popupRef = useRef<PopupType>(null)
  const theme = useTheme()
  const t = useI18n()
  const playMusicInfo = usePlayMusicInfo()
  const togglePlayMethod = useSettingValue('player.togglePlayMethod')

  const [musicList, setMusicList] = useState<LX.Music.MusicInfo[]>([])
  const [tempList, setTempList] = useState<LX.Player.TempPlayListItem[]>([])

  const updateLists = useCallback(() => {
    if (playMusicInfo.listId) {
      setMusicList([...getListMusicSync(playMusicInfo.listId)])
    } else {
      setMusicList([])
    }
    setTempList([...playerState.tempPlayList])
  }, [playMusicInfo.listId])

  useImperativeHandle(ref, () => ({
    show() {
      updateLists()
      if (visible) popupRef.current?.setVisible(true)
      else {
        setVisible(true)
        requestAnimationFrame(() => {
          popupRef.current?.setVisible(true)
        })
      }
    },
  }))

  useEffect(() => {
    updateLists()
  }, [updateLists])

  useEffect(() => {
    const onMusicUpdate = () => updateLists()
    global.app_event.on('myListMusicUpdate', onMusicUpdate)
    global.state_event.on('playTempPlayListChanged', onMusicUpdate)
    global.state_event.on('playMusicInfoChanged', onMusicUpdate)
    return () => {
      global.app_event.off('myListMusicUpdate', onMusicUpdate)
      global.state_event.off('playTempPlayListChanged', onMusicUpdate)
      global.state_event.off('playMusicInfoChanged', onMusicUpdate)
    }
  }, [updateLists])

  // Play mode toggle
  const toggleNextPlayMode = () => {
    let index = MUSIC_TOGGLE_MODE_LIST.indexOf(togglePlayMethod)
    if (++index >= MUSIC_TOGGLE_MODE_LIST.length) index = 0
    const mode = MUSIC_TOGGLE_MODE_LIST[index]
    updateSetting({ 'player.togglePlayMethod': mode })
  }

  const playModeInfo = useMemo(() => {
    switch (togglePlayMethod) {
      case MUSIC_TOGGLE_MODE.listLoop:
        return { icon: 'list-loop', label: t('play_list_loop') }
      case MUSIC_TOGGLE_MODE.random:
        return { icon: 'list-random', label: t('play_list_random') }
      case MUSIC_TOGGLE_MODE.list:
        return { icon: 'list-order', label: t('play_list_order') }
      case MUSIC_TOGGLE_MODE.singleLoop:
        return { icon: 'single-loop', label: t('play_single_loop') }
      default:
        return { icon: 'single', label: t('play_single') }
    }
  }, [togglePlayMethod, t])

  // Play item
  const handlePlayMusic = (index: number) => {
    if (!playMusicInfo.listId) return
    void playList(playMusicInfo.listId, index)
  }

  // Remove item
  const handleRemoveItem = (item: LX.Music.MusicInfo, e: any) => {
    e?.stopPropagation?.()
    if (!playMusicInfo.listId) return
    void removeListMusics(playMusicInfo.listId, [item.id])
    toast(t('list_remove_tip') ?? '已从列表移除')
  }

  // Remove temp item
  const handleRemoveTempItem = (index: number, e: any) => {
    e?.stopPropagation?.()
    removeTempPlayList(index)
    toast(t('list_remove_tip') ?? '已从稍后播放移除')
  }

  // Clear list
  const handleClearList = async() => {
    const isConfirm = await confirmDialog({
      message: '确定清空当前播放列表吗？',
      cancelButtonText: t('dialog_cancel'),
      confirmButtonText: t('dialog_confirm'),
    })
    if (!isConfirm) return
    if (playMusicInfo.listId && musicList.length) {
      await removeListMusics(playMusicInfo.listId, musicList.map(m => m.id))
    }
    clearTempPlayeList()
    toast(t('list_clear_tip') ?? '已清空播放列表')
  }

  const totalCount = musicList.length + tempList.length

  return visible ? (
    <Popup ref={popupRef} title="" {...props}>
      <View style={{ ...styles.container, backgroundColor: theme['c-content-background'] }}>
        {/* Header Bar */}
        <View style={{ ...styles.headerBar, borderBottomColor: theme['c-border-background'] }}>
          <View style={styles.headerLeft}>
            <Text style={styles.headerTitle} color={theme['c-font']} size={16}>
              播放列表
            </Text>
            <Text style={styles.headerCount} color={theme['c-500']} size={12}>
              ({totalCount}首)
            </Text>
          </View>

          <View style={styles.headerRight}>
            {/* Play Mode Toggle */}
            <TouchableOpacity style={styles.modeBtn} activeOpacity={0.6} onPress={toggleNextPlayMode}>
              <Icon name={playModeInfo.icon} size={15} color={theme['c-primary-font']} />
              <Text style={styles.modeText} color={theme['c-primary-font']} size={12}>
                {playModeInfo.label}
              </Text>
            </TouchableOpacity>

            {/* Clear All */}
            {totalCount > 0 ? (
              <TouchableOpacity style={styles.clearBtn} activeOpacity={0.6} onPress={handleClearList}>
                <Icon name="eraser" size={14} color={theme['c-500']} />
                <Text style={styles.clearText} color={theme['c-500']} size={12}>
                  清空
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Content List */}
        {totalCount === 0 ? (
          <View style={styles.emptyContainer}>
            <Text color={theme['c-500']} size={14}>
              播放列表为空
            </Text>
          </View>
        ) : (
          <FlatList
            data={musicList}
            keyExtractor={item => item.id}
            style={styles.list}
            ListHeaderComponent={
              tempList.length ? (
                <View style={styles.tempSection}>
                  <Text style={styles.sectionTitle} color={theme['c-primary-font']} size={13}>
                    稍后播放 ({tempList.length}首)
                  </Text>
                  {tempList.map((tItem, tIdx) => {
                    const m = tItem.musicInfo as LX.Music.MusicInfo
                    return (
                      <View key={`temp_${m.id}_${tIdx}`} style={{ ...styles.listItem, height: ITEM_HEIGHT }}>
                        <View style={styles.itemLeft}>
                          <Badge>稍后</Badge>
                          <Text style={styles.itemName} color={theme['c-font']} numberOfLines={1} size={14}>
                            {m.name}
                          </Text>
                          <Text style={styles.itemSinger} color={theme['c-500']} numberOfLines={1} size={12}>
                            - {m.singer}
                          </Text>
                        </View>
                        <TouchableOpacity style={styles.deleteBtn} onPress={e => handleRemoveTempItem(tIdx, e)}>
                          <Icon name="close" size={13} color={theme['c-500']} />
                        </TouchableOpacity>
                      </View>
                    )
                  })}
                </View>
              ) : null
            }
            renderItem={({ item, index }) => {
              const active = item.id === playMusicInfo.musicInfo?.id
              return (
                <TouchableOpacity
                  style={{
                    ...styles.listItem,
                    height: ITEM_HEIGHT,
                    backgroundColor: active ? theme['c-primary-background-hover'] : 'transparent',
                  }}
                  activeOpacity={0.6}
                  onPress={() => handlePlayMusic(index)}
                >
                  <View style={styles.itemLeft}>
                    {active ? (
                      <Icon name="play-outline" size={13} color={theme['c-primary-font']} style={styles.activeIcon} />
                    ) : (
                      <Text style={styles.indexNum} color={theme['c-500']} size={12}>
                        {index + 1}
                      </Text>
                    )}
                    <Text
                      style={styles.itemName}
                      color={active ? theme['c-primary-font'] : theme['c-font']}
                      numberOfLines={1}
                      size={14}
                    >
                      {item.name}
                    </Text>
                    <Text
                      style={styles.itemSinger}
                      color={active ? theme['c-primary-alpha-200'] : theme['c-500']}
                      numberOfLines={1}
                      size={12}
                    >
                      - {item.singer}
                    </Text>
                  </View>

                  <TouchableOpacity style={styles.deleteBtn} onPress={e => handleRemoveItem(item, e)}>
                    <Icon name="close" size={13} color={theme['c-500']} />
                  </TouchableOpacity>
                </TouchableOpacity>
              )
            }}
          />
        )}
      </View>
    </Popup>
  ) : null
})

const styles = createStyle({
  container: {
    height: 480,
    maxHeight: '75%',
    minHeight: 320,
    width: '100%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    overflow: 'hidden',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 0.5,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    fontWeight: 'bold',
  },
  headerCount: {
    marginLeft: 6,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  modeText: {
    marginLeft: 4,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  clearText: {
    marginLeft: 4,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: {
    flex: 1,
  },
  tempSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  sectionTitle: {
    fontWeight: 'bold',
    marginBottom: 4,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  activeIcon: {
    width: 22,
  },
  indexNum: {
    width: 22,
  },
  itemName: {
    marginLeft: 4,
    flexShrink: 1,
  },
  itemSinger: {
    marginLeft: 6,
    flexShrink: 1,
  },
  deleteBtn: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
})
