import { memo, useCallback, useMemo, useState } from 'react'
import { View, FlatList, TouchableOpacity, StyleSheet, type ListRenderItem } from 'react-native'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { useStatusbarHeight } from '@/store/common/hook'
import { useLrcSet } from '@/plugins/lyric'
import { pop, navigations } from '@/navigation'
import { HEADER_HEIGHT as _HEADER_HEIGHT } from '@/config/constant'
import { scaleSizeH } from '@/utils/pixelRatio'
import { createStyle } from '@/utils/tools'

const HEADER_HEIGHT = scaleSizeH(_HEADER_HEIGHT)

export interface SelectedLyricItem {
  index: number
  text: string
  extendedLyrics: string[]
}

const LyricSelectItem = memo(({
  item,
  selected,
  onToggle,
}: {
  item: SelectedLyricItem
  selected: boolean
  onToggle: (index: number) => void
}) => {
  const theme = useTheme()

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      style={styles.itemRow}
      onPress={() => { onToggle(item.index) }}
    >
      <View
        style={[
          styles.radioCircle,
          {
            borderColor: selected ? theme['c-primary'] : theme['c-450'],
            backgroundColor: selected ? theme['c-primary'] : 'transparent',
          },
        ]}
      >
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
      <View style={styles.textWrap}>
        <Text
          size={15}
          color={selected ? theme['c-primary'] : theme['c-font']}
          style={styles.lyricText}
        >
          {item.text}
        </Text>
        {item.extendedLyrics.map((ext, idx) => (
          <Text
            key={idx}
            size={12}
            color={selected ? theme['c-primary-alpha-300'] : theme['c-font-label']}
            style={styles.extText}
          >
            {ext}
          </Text>
        ))}
      </View>
    </TouchableOpacity>
  )
}, (prev, next) => (
  prev.selected === next.selected &&
  prev.item === next.item &&
  prev.onToggle === next.onToggle
))

export default memo(({ componentId }: { componentId: string }) => {
  const theme = useTheme()
  const statusBarHeight = useStatusbarHeight()
  const rawLines = useLrcSet()
  const [selectedSet, setSelectedSet] = useState<Set<number>>(() => new Set())

  const lyricItems = useMemo<SelectedLyricItem[]>(() => {
    const items: SelectedLyricItem[] = []
    rawLines.forEach((line, index) => {
      const text = line.text?.trim() ?? ''
      if (!text) return
      items.push({
        index,
        text,
        extendedLyrics: (line.extendedLyrics ?? []).map(s => s.trim()).filter(Boolean),
      })
    })
    return items
  }, [rawLines])

  const handleBack = useCallback(() => {
    void pop(componentId)
  }, [componentId])

  const handleToggle = useCallback((index: number) => {
    setSelectedSet(prev => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }, [])

  const handleClear = useCallback(() => {
    setSelectedSet(new Set())
  }, [])

  const handleNext = useCallback(() => {
    if (selectedSet.size === 0) return
    const selectedLines = lyricItems.filter(item => selectedSet.has(item.index))
    if (selectedLines.length === 0) return
    navigations.pushLyricPosterScreen(componentId, selectedLines)
  }, [componentId, lyricItems, selectedSet])

  const renderItem = useCallback<ListRenderItem<SelectedLyricItem>>(({ item }) => (
    <LyricSelectItem
      item={item}
      selected={selectedSet.has(item.index)}
      onToggle={handleToggle}
    />
  ), [handleToggle, selectedSet])

  const keyExtractor = useCallback((item: SelectedLyricItem) => `${item.index}`, [])

  const hasSelected = selectedSet.size > 0

  return (
    <PageContent>
      <StatusBar />
      <View style={{ height: HEADER_HEIGHT + statusBarHeight, paddingTop: statusBarHeight }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={[styles.headerBtn, { width: HEADER_HEIGHT }]}>
            <Icon name="chevron-left" size={18} />
          </TouchableOpacity>
          <Text numberOfLines={1} size={16} style={styles.headerTitle}>选择歌词</Text>
          <TouchableOpacity
            onPress={handleClear}
            disabled={!hasSelected}
            style={[styles.headerRightBtn, { minWidth: HEADER_HEIGHT }]}
          >
            {hasSelected
              ? <Text size={13} color={theme['c-font-label']}>清空</Text>
              : null}
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.listWrap}>
        {lyricItems.length > 0 ? (
          <FlatList
            data={lyricItems}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
          />
        ) : (
          <View style={styles.emptyWrap}>
            <Text size={14} color={theme['c-font-label']}>暂无可选择的歌词</Text>
          </View>
        )}
      </View>

      <View style={[styles.footer, { borderTopColor: theme['c-border-background'] }]}>
        <TouchableOpacity
          activeOpacity={0.7}
          disabled={!hasSelected}
          onPress={handleNext}
          style={styles.nextBtn}
        >
          <Text
            size={15}
            color={hasSelected ? theme['c-primary'] : theme['c-400']}
          >
            {hasSelected ? `下一步 (${selectedSet.size})` : '下一步'}
          </Text>
        </TouchableOpacity>
      </View>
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
  headerRightBtn: {
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  listWrap: {
    flex: 1,
  },
  listContent: {
    paddingVertical: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 18,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  textWrap: {
    flex: 1,
    marginLeft: 14,
  },
  lyricText: {
    lineHeight: 22,
  },
  extText: {
    marginTop: 2,
    lineHeight: 18,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footer: {
    height: 50,
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  nextBtn: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
})
