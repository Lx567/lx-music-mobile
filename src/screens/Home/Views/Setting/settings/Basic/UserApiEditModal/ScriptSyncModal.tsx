import { useRef, useImperativeHandle, forwardRef, useState } from 'react'
import { View } from 'react-native'
import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import Text from '@/components/common/Text'
import Input, { type InputType } from '@/components/common/Input'
import CheckBox from '@/components/common/CheckBox'
import { createStyle, tipDialog, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { getUserApiSyncConfig, saveUserApiSyncConfig } from '@/utils/data'
import { syncUserApisFromUrl } from '@/core/userApiSync'

export interface ScriptSyncModalType {
  show: () => void
}

const formatTime = (ts: number) => {
  if (!ts) return '-'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default forwardRef<ScriptSyncModalType, {}>((props, ref) => {
  const t = useI18n()
  const theme = useTheme()
  const alertRef = useRef<ConfirmAlertType>(null)
  const inputRef = useRef<InputType>(null)
  const [visible, setVisible] = useState(false)
  const [url, setUrl] = useState('')
  const [autoSync, setAutoSync] = useState(false)
  const [removeMissing, setRemoveMissing] = useState(true)
  const [lastSyncTime, setLastSyncTime] = useState(0)
  const [syncing, setSyncing] = useState(false)

  const loadConfigAndShow = async() => {
    const config = await getUserApiSyncConfig()
    setUrl(config.url)
    setAutoSync(config.autoSync)
    setRemoveMissing(config.removeMissing)
    setLastSyncTime(config.lastSyncTime)
    setSyncing(false)
    alertRef.current?.setVisible(true)
    if (!config.url) {
      setTimeout(() => {
        inputRef.current?.focus()
      }, 300)
    }
  }

  useImperativeHandle(ref, () => ({
    show() {
      if (visible) void loadConfigAndShow()
      else {
        setVisible(true)
        requestAnimationFrame(() => {
          void loadConfigAndShow()
        })
      }
    },
  }))

  const handleToggleAutoSync = (checked: boolean) => {
    setAutoSync(checked)
    void saveUserApiSyncConfig({
      url: url.trim(),
      autoSync: checked,
      removeMissing,
      lastSyncTime,
    })
  }

  const handleToggleRemoveMissing = (checked: boolean) => {
    setRemoveMissing(checked)
    void saveUserApiSyncConfig({
      url: url.trim(),
      autoSync,
      removeMissing: checked,
      lastSyncTime,
    })
  }

  const handleCancel = () => {
    if (syncing) return
    void saveUserApiSyncConfig({
      url: url.trim(),
      autoSync,
      removeMissing,
      lastSyncTime,
    })
  }

  const handleSync = async() => {
    const cleanUrl = url.trim()
    if (!/^https?:\/\//i.test(cleanUrl)) {
      toast(t('user_api_sync_invalid_url'), 'long')
      return
    }
    setSyncing(true)
    try {
      const res = await syncUserApisFromUrl(cleanUrl, {
        removeMissing,
        autoSync,
      })
      const updatedConfig = await getUserApiSyncConfig()
      setLastSyncTime(updatedConfig.lastSyncTime)
      const summary = t('user_api_sync_result', {
        added: res.added,
        updated: res.updated,
        unchanged: res.unchanged,
        removed: res.removed,
        failed: res.failed,
      })
      alertRef.current?.setVisible(false)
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

  return (
    visible
      ? (
          <ConfirmAlert
            ref={alertRef}
            onCancel={handleCancel}
            onConfirm={() => { void handleSync() }}
            disabledConfirm={syncing}
            cancelText={t('cancel')}
            confirmText={syncing ? t('user_api_sync_loading') : t('user_api_sync_btn_confirm')}
          >
            <View style={styles.container}>
              <Text size={15} style={styles.title}>{t('user_api_sync_title')}</Text>
              <Input
                ref={inputRef}
                value={url}
                onChangeText={setUrl}
                placeholder={t('user_api_sync_url_placeholder')}
                style={{ ...styles.input, backgroundColor: theme['c-primary-input-background'] }}
              />
              <Text size={11} color={theme['c-font-label']} style={styles.meta}>
                {t('user_api_sync_last_time', { time: formatTime(lastSyncTime) })}
              </Text>
              <Text size={11} color={theme['c-font-label']} style={styles.meta}>
                {t('user_api_sync_format_tip')}
              </Text>
              <View style={styles.options}>
                <CheckBox
                  check={removeMissing}
                  label={t('user_api_sync_remove_missing')}
                  onChange={handleToggleRemoveMissing}
                  size={0.9}
                />
                <CheckBox
                  check={autoSync}
                  label={t('user_api_sync_auto_sync')}
                  onChange={handleToggleAutoSync}
                  size={0.9}
                />
              </View>
            </View>
          </ConfirmAlert>
        )
      : null
  )
})

const styles = createStyle({
  container: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 290,
    flexDirection: 'column',
    gap: 8,
  },
  title: {
    marginBottom: 2,
  },
  input: {
    borderRadius: 4,
  },
  meta: {
    lineHeight: 16,
  },
  options: {
    marginTop: 4,
    gap: 8,
  },
})
