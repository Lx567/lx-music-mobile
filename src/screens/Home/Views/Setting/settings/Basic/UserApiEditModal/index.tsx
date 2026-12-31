import { useRef, useImperativeHandle, forwardRef, useState } from 'react'
import Text from '@/components/common/Text'
import { View, TouchableOpacity } from 'react-native'
import { createStyle, openUrl, tipDialog, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import Dialog, { type DialogType } from '@/components/common/Dialog'
import Button from '@/components/common/Button'
import List from './List'
import ScriptSyncModal, { type ScriptSyncModalType } from './ScriptSyncModal'
import { getUserApiSyncConfig } from '@/utils/data'
import { syncUserApisFromUrl } from '@/core/userApiSync'

export interface UserApiEditModalType {
  show: () => void
}

export default forwardRef<UserApiEditModalType, {}>((props, ref) => {
  const dialogRef = useRef<DialogType>(null)
  const syncModalRef = useRef<ScriptSyncModalType>(null)
  const [visible, setVisible] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const theme = useTheme()
  const t = useI18n()

  const handleShow = () => {
    dialogRef.current?.setVisible(true)
  }
  useImperativeHandle(ref, () => ({
    show() {
      if (visible) handleShow()
      else {
        setVisible(true)
        requestAnimationFrame(() => {
          handleShow()
        })
      }
    },
  }))

  const handleCancel = () => {
    dialogRef.current?.setVisible(false)
  }

  const handleQuickSync = async() => {
    if (syncing) return
    const config = await getUserApiSyncConfig()
    if (!config.url) {
      syncModalRef.current?.show()
      return
    }
    setSyncing(true)
    toast(t('user_api_sync_loading'))
    try {
      const res = await syncUserApisFromUrl(config.url, {
        removeMissing: config.removeMissing,
        autoSync: config.autoSync,
      })
      const summary = t('user_api_sync_result', {
        added: res.added,
        updated: res.updated,
        unchanged: res.unchanged,
        removed: res.removed,
        failed: res.failed,
      })
      if (res.errors.length) {
        void tipDialog({
          title: t('user_api_sync_title'),
          message: `${summary}\n\n${res.errors.join('\n')}`,
          btnText: t('ok'),
        })
      } else {
        toast(summary, 'long')
      }
    } catch (err: any) {
      toast(t('user_api_sync_failed_tip', { message: err?.message ?? String(err) }), 'long')
    } finally {
      setSyncing(false)
    }
  }

  const openFAQPage = () => {
    void openUrl('https://lyswhut.github.io/lx-music-doc/mobile/custom-source')
  }

  return (
    visible
      ? (
          <Dialog ref={dialogRef} bgHide={false}>
            <View style={styles.content}>
              <Text size={16} style={styles.title}>{t('user_api_title')}</Text>
              <List />
              <View style={styles.tips}>
                <Text style={styles.tipsText} size={12}>
                  {t('user_api_readme')}
                </Text>
                <TouchableOpacity onPress={openFAQPage}>
                  <Text style={{ ...styles.tipsText, textDecorationLine: 'underline' }} size={12} color={theme['c-primary-font']}>FAQ</Text>
                </TouchableOpacity>
                <View>
                  <Text style={styles.tipsText} size={12}>{t('user_api_note')}</Text>
                </View>
                <View>
                  <Text style={styles.tipsText} size={11} color={theme['c-font-label']}>{t('user_api_sync_longpress_tip')}</Text>
                </View>
              </View>
            </View>
            <View style={styles.btns}>
              <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={handleCancel}>
                <Text size={14} color={theme['c-button-font']}>{t('close')}</Text>
              </Button>
              <Button
                style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }}
                disabled={syncing}
                onPress={() => { void handleQuickSync() }}
                onLongPress={() => { syncModalRef.current?.show() }}
              >
                <Text size={14} color={theme['c-button-font']}>{syncing ? t('user_api_sync_loading') : t('user_api_sync_btn')}</Text>
              </Button>
            </View>
            <ScriptSyncModal ref={syncModalRef} />
          </Dialog>
        ) : null
  )
})


const styles = createStyle({
  content: {
    flexShrink: 1,
    paddingHorizontal: 8,
    paddingTop: 15,
    paddingBottom: 10,
    flexDirection: 'column',
  },
  title: {
    marginBottom: 15,
    textAlign: 'center',
  },
  tips: {
    paddingHorizontal: 7,
    marginTop: 15,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tipsText: {
    marginTop: 8,
    textAlignVertical: 'bottom',
  },
  btns: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingBottom: 15,
    paddingLeft: 15,
  },
  btn: {
    flex: 1,
    padding: 10,
    alignItems: 'center',
    borderRadius: 4,
    marginRight: 15,
  },
})
