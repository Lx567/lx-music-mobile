import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  View,
  ScrollView,
  TouchableOpacity,
  Image as RNImage,
  Text as RNText,
  StyleSheet,
  Platform,
  findNodeHandle,
  ActivityIndicator,
} from 'react-native'
import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Dialog, { type DialogType } from '@/components/common/Dialog'
import Input from '@/components/common/Input'
import Button from '@/components/common/Button'
import { defaultHeaders } from '@/components/common/Image'
import { useTheme } from '@/store/theme/hook'
import { useStatusbarHeight } from '@/store/common/hook'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { useWindowSize } from '@/utils/hooks'
import { pop } from '@/navigation'
import { HEADER_HEIGHT as _HEADER_HEIGHT, storageDataPrefix } from '@/config/constant'
import { scaleSizeH } from '@/utils/pixelRatio'
import { createStyle, requestStoragePermission, toast } from '@/utils/tools'
import { getData, saveData } from '@/plugins/storage'
import { captureViewToCache, saveImageToGallery, shareImage } from '@/utils/nativeModules/utils'
import { type SelectedLyricItem } from '../LyricSelect'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const appLogo = require('@/resources/images/appLogo.png')

const HEADER_HEIGHT = scaleSizeH(_HEADER_HEIGHT)

type PosterLayout = 'vertical' | 'horizontal'

interface PosterConfig {
  authorName: string
  appName: string
  align: 'left' | 'center'
  showExtended: boolean
  layout: PosterLayout
}

const DEFAULT_POSTER_CONFIG: PosterConfig = {
  authorName: '不学习的小东西',
  appName: 'LX Music',
  align: 'left',
  showExtended: true,
  layout: 'vertical',
}

const LAYOUT_TABS: readonly PosterLayout[] = ['vertical', 'horizontal']

export default memo(({
  componentId,
  lines,
}: {
  componentId: string
  lines: SelectedLyricItem[]
}) => {
  const theme = useTheme()
  const statusBarHeight = useStatusbarHeight()
  const musicInfo = usePlayerMusicInfo()
  const { width: winWidth } = useWindowSize()

  const pagerViewRef = useRef<PagerView>(null)
  const verticalPosterRef = useRef<View>(null)
  const horizontalPosterRef = useRef<View>(null)
  const editDialogRef = useRef<DialogType>(null)

  const [busy, setBusy] = useState(false)
  const [picError, setPicError] = useState(false)
  const [config, setConfig] = useState<PosterConfig>(DEFAULT_POSTER_CONFIG)
  const [activeLayout, setActiveLayout] = useState<PosterLayout>(DEFAULT_POSTER_CONFIG.layout)

  const [draftAuthor, setDraftAuthor] = useState(DEFAULT_POSTER_CONFIG.authorName)
  const [draftAppName, setDraftAppName] = useState(DEFAULT_POSTER_CONFIG.appName)
  const [draftAlign, setDraftAlign] = useState<'left' | 'center'>(DEFAULT_POSTER_CONFIG.align)
  const [draftShowExtended, setDraftShowExtended] = useState(DEFAULT_POSTER_CONFIG.showExtended)

  useEffect(() => {
    void getData<Partial<PosterConfig>>(storageDataPrefix.lyricPosterConfig).then((saved) => {
      if (!saved) return
      const savedLayout: PosterLayout = saved.layout === 'horizontal' ? 'horizontal' : 'vertical'
      setConfig({
        authorName: typeof saved.authorName === 'string' ? saved.authorName : DEFAULT_POSTER_CONFIG.authorName,
        appName: typeof saved.appName === 'string' && saved.appName.trim() ? saved.appName : DEFAULT_POSTER_CONFIG.appName,
        align: saved.align === 'center' ? 'center' : 'left',
        showExtended: typeof saved.showExtended === 'boolean' ? saved.showExtended : DEFAULT_POSTER_CONFIG.showExtended,
        layout: savedLayout,
      })
      setActiveLayout(savedLayout)
      if (savedLayout === 'horizontal') {
        requestAnimationFrame(() => {
          pagerViewRef.current?.setPageWithoutAnimation(1)
        })
      }
    })
  }, [])

  useEffect(() => {
    setPicError(false)
  }, [musicInfo.pic])

  const verticalCardWidth = useMemo(() => Math.min(winWidth - 40, 360), [winWidth])
  const horizontalCardWidth = useMemo(() => Math.min(winWidth - 20, 420), [winWidth])
  const horizontalCoverSize = useMemo(() => Math.round((horizontalCardWidth - 32) * 0.36), [horizontalCardWidth])

  const picUri = useMemo(() => {
    const raw = musicInfo.pic
    if (!raw) return null
    return raw.startsWith('/') ? `file://${raw}` : raw
  }, [musicInfo.pic])

  const displayAuthor = useMemo(() => {
    const trimmed = config.authorName.trim()
    if (!trimmed) return ''
    return trimmed.startsWith('@') ? trimmed : `@${trimmed}`
  }, [config.authorName])

  const handleBack = useCallback(() => {
    void pop(componentId)
  }, [componentId])

  const switchLayout = useCallback((layout: PosterLayout) => {
    setActiveLayout(layout)
    pagerViewRef.current?.setPage(layout === 'vertical' ? 0 : 1)
    setConfig(prev => {
      if (prev.layout === layout) return prev
      const next = { ...prev, layout }
      void saveData(storageDataPrefix.lyricPosterConfig, next)
      return next
    })
  }, [])

  const onPageSelected = useCallback(({ nativeEvent }: PagerViewOnPageSelectedEvent) => {
    const nextLayout = LAYOUT_TABS[nativeEvent.position] ?? 'vertical'
    setActiveLayout(nextLayout)
    setConfig(prev => {
      if (prev.layout === nextLayout) return prev
      const next = { ...prev, layout: nextLayout }
      void saveData(storageDataPrefix.lyricPosterConfig, next)
      return next
    })
  }, [])

  const capturePosterFile = useCallback(async(): Promise<string> => {
    const targetRef = activeLayout === 'horizontal' ? horizontalPosterRef.current : verticalPosterRef.current
    const node = findNodeHandle(targetRef)
    if (!node) throw new Error('海报视图未就绪')
    return captureViewToCache(node)
  }, [activeLayout])

  const handleSave = useCallback(async() => {
    if (busy) return
    setBusy(true)
    try {
      if (Platform.OS === 'android' && Number(Platform.Version) < 29) {
        const granted = await requestStoragePermission()
        if (!granted) {
          toast('请先授予存储权限以保存海报到相册')
          return
        }
      }
      const cachePath = await capturePosterFile()
      await saveImageToGallery(cachePath)
      toast('已保存到相册 (Pictures/LX Music)')
    } catch (err: any) {
      toast(`保存失败: ${err?.message ?? '未知错误'}`)
    } finally {
      setBusy(false)
    }
  }, [busy, capturePosterFile])

  const handleShare = useCallback(async() => {
    if (busy) return
    setBusy(true)
    try {
      const cachePath = await capturePosterFile()
      await shareImage(cachePath, '分享歌词海报')
    } catch (err: any) {
      toast(`分享失败: ${err?.message ?? '未知错误'}`)
    } finally {
      setBusy(false)
    }
  }, [busy, capturePosterFile])

  const handleOpenEdit = useCallback(() => {
    setDraftAuthor(config.authorName)
    setDraftAppName(config.appName)
    setDraftAlign(config.align)
    setDraftShowExtended(config.showExtended)
    editDialogRef.current?.setVisible(true)
  }, [config])

  const handleConfirmEdit = useCallback(() => {
    const nextConfig: PosterConfig = {
      authorName: draftAuthor.trim(),
      appName: draftAppName.trim() || DEFAULT_POSTER_CONFIG.appName,
      align: draftAlign,
      showExtended: draftShowExtended,
      layout: activeLayout,
    }
    setConfig(nextConfig)
    void saveData(storageDataPrefix.lyricPosterConfig, nextConfig)
    editDialogRef.current?.setVisible(false)
    toast('海报信息已更新')
  }, [activeLayout, draftAlign, draftAppName, draftAuthor, draftShowExtended])

  const hasExtendedLyrics = useMemo(() => lines.some(l => l.extendedLyrics.length > 0), [lines])

  const renderCover = (compact = false) => {
    if (picUri && !picError) {
      return (
        <RNImage
          source={{ uri: picUri, headers: defaultHeaders }}
          style={styles.coverImg}
          resizeMode="cover"
          onError={() => { setPicError(true) }}
        />
      )
    }
    return (
      <View style={styles.coverPlaceholder}>
        <RNImage
          source={appLogo}
          style={compact ? styles.coverPlaceholderLogoCompact : styles.coverPlaceholderLogo}
          resizeMode="contain"
        />
        {!compact ? (
          <RNText numberOfLines={2} style={styles.coverPlaceholderTitle}>
            {musicInfo.name || config.appName}
          </RNText>
        ) : null}
      </View>
    )
  }

  return (
    <PageContent>
      <StatusBar />
      <View style={{ height: HEADER_HEIGHT + statusBarHeight, paddingTop: statusBarHeight }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={[styles.headerBtn, { width: HEADER_HEIGHT }]}>
            <Icon name="chevron-left" size={18} />
          </TouchableOpacity>
          <Text numberOfLines={1} size={16} style={styles.headerTitle}>海报</Text>
          <View style={{ width: HEADER_HEIGHT }} />
        </View>
      </View>

      <View style={styles.layoutBar}>
        <View style={[styles.layoutTabs, { backgroundColor: theme['c-primary-light-400-alpha-700'], borderColor: theme['c-border-background'] }]}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => { switchLayout('vertical') }}
            style={[
              styles.layoutTabBtn,
              activeLayout === 'vertical' ? { backgroundColor: theme['c-primary'] } : null,
            ]}
          >
            <Text size={12} color={activeLayout === 'vertical' ? '#FFFFFF' : theme['c-font']}>竖版</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => { switchLayout('horizontal') }}
            style={[
              styles.layoutTabBtn,
              activeLayout === 'horizontal' ? { backgroundColor: theme['c-primary'] } : null,
            ]}
          >
            <Text size={12} color={activeLayout === 'horizontal' ? '#FFFFFF' : theme['c-font']}>横版</Text>
          </TouchableOpacity>
        </View>
        <Text size={11} color={theme['c-font-label']} style={styles.swipeHint}>左右滑动切换排版</Text>
      </View>

      <PagerView
        ref={pagerViewRef}
        style={styles.pagerView}
        initialPage={0}
        onPageSelected={onPageSelected}
      >
        <View key="vertical" collapsable={false} style={styles.pageWrap}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <View
              ref={verticalPosterRef}
              collapsable={false}
              style={[styles.vPosterCard, { width: verticalCardWidth }]}
            >
              <View style={styles.vCoverBox}>
                {renderCover(false)}
              </View>

              <View style={styles.vLyricSection}>
                <RNText style={[styles.quoteMark, { textAlign: config.align }]}>“</RNText>
                {lines.map((line) => (
                  <View key={line.index} style={styles.vLyricBlock}>
                    <RNText style={[styles.vLyricLineText, { textAlign: config.align }]}>
                      {line.text}
                    </RNText>
                    {config.showExtended && line.extendedLyrics.map((ext, idx) => (
                      <RNText key={idx} style={[styles.vLyricExtText, { textAlign: config.align }]}>
                        {ext}
                      </RNText>
                    ))}
                  </View>
                ))}
              </View>

              <View style={styles.vMetaSection}>
                <RNText numberOfLines={1} style={styles.vSongName}>
                  {musicInfo.name || '未知歌曲'}
                </RNText>
                <RNText numberOfLines={1} style={styles.vSingerName}>
                  {musicInfo.singer || '未知歌手'}
                </RNText>

                <View style={styles.vBrandRow}>
                  <View style={styles.brandLeft}>
                    <RNImage source={appLogo} style={styles.brandLogo} resizeMode="contain" />
                    <RNText style={styles.brandAppName}>{config.appName}</RNText>
                  </View>
                  {displayAuthor ? (
                    <RNText numberOfLines={1} style={styles.vBrandAuthor}>
                      {displayAuthor}
                    </RNText>
                  ) : null}
                </View>
              </View>
            </View>
          </ScrollView>
        </View>

        <View key="horizontal" collapsable={false} style={styles.pageWrap}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <View
              ref={horizontalPosterRef}
              collapsable={false}
              style={[styles.hPosterCard, { width: horizontalCardWidth }]}
            >
              <View style={styles.hTopRow}>
                <View style={[styles.hCoverBox, { width: horizontalCoverSize, height: horizontalCoverSize }]}>
                  {renderCover(true)}
                </View>

                <View style={[styles.hLyricCol, { minHeight: horizontalCoverSize }]}>
                  <RNText style={[styles.hQuoteMark, { textAlign: config.align }]}>“</RNText>
                  {lines.map((line) => (
                    <View key={line.index} style={styles.hLyricBlock}>
                      <RNText style={[styles.hLyricLineText, { textAlign: config.align }]}>
                        {line.text}
                      </RNText>
                      {config.showExtended && line.extendedLyrics.map((ext, idx) => (
                        <RNText key={idx} style={[styles.hLyricExtText, { textAlign: config.align }]}>
                          {ext}
                        </RNText>
                      ))}
                    </View>
                  ))}
                </View>
              </View>

              <View style={styles.hDivider} />

              <View style={styles.hFooterRow}>
                <View style={styles.hSongInfo}>
                  <RNText numberOfLines={1} style={styles.hSongName}>
                    {musicInfo.name || '未知歌曲'}
                  </RNText>
                  <RNText numberOfLines={1} style={styles.hSingerName}>
                    {musicInfo.singer || '未知歌手'}
                  </RNText>
                </View>

                <View style={styles.hBrandCol}>
                  <View style={styles.brandLeft}>
                    <RNImage source={appLogo} style={styles.hBrandLogo} resizeMode="contain" />
                    <RNText style={styles.hBrandAppName}>{config.appName}</RNText>
                  </View>
                  {displayAuthor ? (
                    <RNText numberOfLines={1} style={styles.hBrandAuthor}>
                      {displayAuthor}
                    </RNText>
                  ) : null}
                </View>
              </View>
            </View>
          </ScrollView>
        </View>
      </PagerView>

      <View style={[styles.bottomBar, { borderTopColor: theme['c-border-background'] }]}>
        <TouchableOpacity
          activeOpacity={0.7}
          disabled={busy}
          onPress={() => { void handleSave() }}
          style={styles.actionBtn}
        >
          <Text size={15} color={theme['c-font']}>保存</Text>
        </TouchableOpacity>
        <View style={[styles.dividerV, { backgroundColor: theme['c-border-background'] }]} />
        <TouchableOpacity
          activeOpacity={0.7}
          disabled={busy}
          onPress={() => { void handleShare() }}
          style={styles.actionBtn}
        >
          <Text size={15} color={theme['c-primary']}>分享</Text>
        </TouchableOpacity>
        <View style={[styles.dividerV, { backgroundColor: theme['c-border-background'] }]} />
        <TouchableOpacity
          activeOpacity={0.7}
          disabled={busy}
          onPress={handleOpenEdit}
          style={styles.actionBtn}
        >
          <Text size={15} color={theme['c-font']}>编辑</Text>
        </TouchableOpacity>
      </View>

      {busy ? (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={theme['c-primary']} />
        </View>
      ) : null}

      <Dialog ref={editDialogRef} title="编辑海报信息">
        <View style={styles.dialogBody}>
          <Text size={13} color={theme['c-font-label']} style={styles.fieldLabel}>我的名字</Text>
          <View style={[styles.inputBox, { borderColor: theme['c-border-background'] }]}>
            <Input
              value={draftAuthor}
              onChangeText={setDraftAuthor}
              placeholder="输入你的名字（自动加 @）"
              clearBtn
            />
          </View>

          <Text size={13} color={theme['c-font-label']} style={styles.fieldLabel}>软件名称</Text>
          <View style={[styles.inputBox, { borderColor: theme['c-border-background'] }]}>
            <Input
              value={draftAppName}
              onChangeText={setDraftAppName}
              placeholder="LX Music"
              clearBtn
            />
          </View>

          <Text size={13} color={theme['c-font-label']} style={styles.fieldLabel}>歌词对齐</Text>
          <View style={styles.optionRow}>
            <TouchableOpacity
              onPress={() => { setDraftAlign('left') }}
              style={[
                styles.optionChip,
                {
                  borderColor: draftAlign === 'left' ? theme['c-primary'] : theme['c-border-background'],
                  backgroundColor: draftAlign === 'left' ? theme['c-primary-light-400-alpha-700'] : 'transparent',
                },
              ]}
            >
              <Text size={13} color={draftAlign === 'left' ? theme['c-primary'] : theme['c-font']}>左对齐</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => { setDraftAlign('center') }}
              style={[
                styles.optionChip,
                {
                  borderColor: draftAlign === 'center' ? theme['c-primary'] : theme['c-border-background'],
                  backgroundColor: draftAlign === 'center' ? theme['c-primary-light-400-alpha-700'] : 'transparent',
                },
              ]}
            >
              <Text size={13} color={draftAlign === 'center' ? theme['c-primary'] : theme['c-font']}>居中</Text>
            </TouchableOpacity>
          </View>

          {hasExtendedLyrics ? (
            <TouchableOpacity
              onPress={() => { setDraftShowExtended(v => !v) }}
              style={styles.toggleRow}
            >
              <Icon
                name={draftShowExtended ? 'checkbox-marked' : 'checkbox-blank-outline'}
                size={18}
                color={draftShowExtended ? theme['c-primary'] : theme['c-font-label']}
              />
              <Text size={13} style={styles.toggleText}>显示翻译/音译歌词</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.dialogBtns}>
            <Button
              style={[styles.dialogBtn, { backgroundColor: theme['c-button-background'] }]}
              onPress={() => { editDialogRef.current?.setVisible(false) }}
            >
              <Text color={theme['c-button-font']}>取消</Text>
            </Button>
            <Button
              style={[styles.dialogBtn, { backgroundColor: theme['c-button-background'], marginLeft: 12 }]}
              onPress={handleConfirmEdit}
            >
              <Text color={theme['c-button-font']}>确定</Text>
            </Button>
          </View>
        </View>
      </Dialog>
    </PageContent>
  )
})

const styles = createStyle({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    height: '100%',
  },
  headerBtn: {
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
  },
  layoutBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    paddingBottom: 4,
    paddingHorizontal: 16,
  },
  layoutTabs: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 2,
  },
  layoutTabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 14,
  },
  swipeHint: {
    marginLeft: 10,
  },
  pagerView: {
    flex: 1,
  },
  pageWrap: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 10,
  },

  // 竖版海报样式
  vPosterCard: {
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 8,
    elevation: 4,
  },
  vCoverBox: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 6,
    backgroundColor: '#F3F4F6',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  coverImg: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    backgroundColor: '#EEF2F5',
  },
  coverPlaceholderLogo: {
    width: 64,
    height: 64,
    marginBottom: 12,
  },
  coverPlaceholderLogoCompact: {
    width: 44,
    height: 44,
  },
  coverPlaceholderTitle: {
    fontSize: 16,
    color: '#555555',
    textAlign: 'center',
  },
  quoteMark: {
    fontSize: 28,
    lineHeight: 28,
    color: '#D2D7DF',
    fontWeight: '700',
    marginBottom: 2,
  },
  vLyricSection: {
    marginTop: 18,
    marginBottom: 18,
    paddingHorizontal: 4,
  },
  vLyricBlock: {
    marginBottom: 9,
  },
  vLyricLineText: {
    fontSize: 16,
    lineHeight: 26,
    color: '#1F2329',
    letterSpacing: 0.2,
  },
  vLyricExtText: {
    fontSize: 13,
    lineHeight: 20,
    color: '#646A73',
    marginTop: 2,
  },
  vMetaSection: {
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E8EBF0',
    paddingHorizontal: 4,
  },
  vSongName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2B2F36',
    lineHeight: 20,
  },
  vSingerName: {
    fontSize: 12.5,
    color: '#7A818C',
    lineHeight: 18,
    marginTop: 2,
  },
  vBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandLogo: {
    width: 18,
    height: 18,
    borderRadius: 4,
  },
  brandAppName: {
    fontSize: 12,
    fontWeight: '500',
    color: '#5C626B',
    marginLeft: 6,
  },
  vBrandAuthor: {
    fontSize: 12,
    color: '#8C939D',
    marginLeft: 10,
    flexShrink: 1,
    textAlign: 'right',
  },

  // 横版海报样式
  hPosterCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 8,
    elevation: 4,
  },
  hTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  hCoverBox: {
    borderRadius: 6,
    backgroundColor: '#F3F4F6',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  hLyricCol: {
    flex: 1,
    marginLeft: 14,
    justifyContent: 'center',
  },
  hQuoteMark: {
    fontSize: 22,
    lineHeight: 22,
    color: '#D2D7DF',
    fontWeight: '700',
    marginBottom: 2,
  },
  hLyricBlock: {
    marginBottom: 6,
  },
  hLyricLineText: {
    fontSize: 14.5,
    lineHeight: 22,
    color: '#1F2329',
    letterSpacing: 0.2,
  },
  hLyricExtText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#646A73',
    marginTop: 2,
  },
  hDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E8EBF0',
    marginTop: 14,
    marginBottom: 12,
  },
  hFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hSongInfo: {
    flex: 1,
    paddingRight: 12,
  },
  hSongName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#2B2F36',
    lineHeight: 19,
  },
  hSingerName: {
    fontSize: 12,
    color: '#7A818C',
    lineHeight: 17,
    marginTop: 2,
  },
  hBrandCol: {
    alignItems: 'flex-end',
    flexShrink: 0,
    maxWidth: '48%',
  },
  hBrandLogo: {
    width: 16,
    height: 16,
    borderRadius: 4,
  },
  hBrandAppName: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#5C626B',
    marginLeft: 5,
  },
  hBrandAuthor: {
    fontSize: 11.5,
    color: '#8C939D',
    marginTop: 3,
    textAlign: 'right',
  },

  bottomBar: {
    height: 50,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionBtn: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dividerV: {
    width: StyleSheet.hairlineWidth,
    height: '45%',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dialogBody: {
    paddingHorizontal: 15,
    paddingVertical: 14,
    minWidth: 260,
  },
  fieldLabel: {
    marginBottom: 6,
    marginTop: 6,
  },
  inputBox: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 4,
    paddingHorizontal: 6,
    marginBottom: 6,
    height: 36,
    justifyContent: 'center',
  },
  optionRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  optionChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 4,
    borderWidth: 1,
    marginRight: 10,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    marginBottom: 6,
  },
  toggleText: {
    marginLeft: 8,
  },
  dialogBtns: {
    flexDirection: 'row',
    marginTop: 12,
  },
  dialogBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 4,
  },
})
