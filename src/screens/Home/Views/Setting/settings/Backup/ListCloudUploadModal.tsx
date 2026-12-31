import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { View } from 'react-native'
import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import Text from '@/components/common/Text'
import Input from '@/components/common/Input'
import { createStyle, tipDialog, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { getListCloudSyncConfig, saveListCloudSyncConfig, uploadPlayListToGitee } from '@/core/listCloudSync'

export interface ListCloudUploadModalType {
  show: () => void
}

const formatTime = (ts: number) => {
  if (!ts) return '-'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default forwardRef<ListCloudUploadModalType, {}>((props, ref) => {
  const theme = useTheme()
  const alertRef = useRef<ConfirmAlertType>(null)
  const [visible, setVisible] = useState(false)
  const [repo, setRepo] = useState('lx567567/lx-music-sources')
  const [path, setPath] = useState('lx_list.lxmc')
  const [branch, setBranch] = useState('master')
  const [token, setToken] = useState('')
  const [lastUploadTime, setLastUploadTime] = useState(0)
  const [uploading, setUploading] = useState(false)

  const loadAndShow = async() => {
    const cfg = await getListCloudSyncConfig()
    setRepo(cfg.repo)
    setPath(cfg.path)
    setBranch(cfg.branch)
    setToken(cfg.token)
    setLastUploadTime(cfg.lastUploadTime)
    setUploading(false)
    alertRef.current?.setVisible(true)
  }

  useImperativeHandle(ref, () => ({
    show() {
      if (visible) void loadAndShow()
      else {
        setVisible(true)
        requestAnimationFrame(() => { void loadAndShow() })
      }
    },
  }))

  const handleCancel = () => {
    if (uploading) return
    void saveListCloudSyncConfig({
      repo: repo.trim(),
      path: path.trim(),
      branch: branch.trim() || 'master',
      token: token.trim(),
      lastUploadTime,
    })
  }

  const handleUpload = async() => {
    if (uploading) return
    setUploading(true)
    try {
      const res = await uploadPlayListToGitee({ repo, path, branch, token })
      const cfg = await getListCloudSyncConfig()
      setLastUploadTime(cfg.lastUploadTime)
      alertRef.current?.setVisible(false)
      void tipDialog({
        title: '歌单云端上传成功',
        message: `已上传 ${res.listCount} 个列表（共 ${res.songCount} 首，${(res.byteSize / 1024).toFixed(1)} KB）。\n桌面端和电视端重启后会自动拉取同步。\n\n${res.rawUrl}`,
        btnText: '确定',
      })
    } catch (err: any) {
      toast(`上传失败：${err?.message ?? String(err)}`, 'long')
    } finally {
      setUploading(false)
    }
  }

  return (
    visible
      ? (
          <ConfirmAlert
            ref={alertRef}
            onCancel={handleCancel}
            onConfirm={() => { void handleUpload() }}
            disabledConfirm={uploading}
            cancelText="关闭"
            confirmText={uploading ? '上传中...' : '保存并上传'}
          >
            <View style={styles.container}>
              <Text size={15} style={styles.title}>歌单上传到 Gitee 云端</Text>
              <Text size={11} color={theme['c-font-label']}>Gitee 仓库（用户名/仓库名）</Text>
              <Input value={repo} onChangeText={setRepo} placeholder="lx567567/lx-music-sources" style={{ ...styles.input, backgroundColor: theme['c-primary-input-background'] }} />
              <Text size={11} color={theme['c-font-label']}>文件路径 / 分支</Text>
              <View style={styles.row}>
                <Input value={path} onChangeText={setPath} placeholder="lx_list.lxmc" style={{ ...styles.input, flex: 2, backgroundColor: theme['c-primary-input-background'] }} />
                <Input value={branch} onChangeText={setBranch} placeholder="master" style={{ ...styles.input, flex: 1, marginLeft: 8, backgroundColor: theme['c-primary-input-background'] }} />
              </View>
              <Text size={11} color={theme['c-font-label']}>Gitee 私人令牌（仅保存在本机）</Text>
              <Input value={token} onChangeText={setToken} secureTextEntry placeholder="粘贴 Gitee 32 位私人令牌" style={{ ...styles.input, backgroundColor: theme['c-primary-input-background'] }} />
              <Text size={11} color={theme['c-font-label']}>上次上传：{formatTime(lastUploadTime)}</Text>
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
    gap: 6,
  },
  title: {
    marginBottom: 4,
  },
  row: {
    flexDirection: 'row',
  },
  input: {
    borderRadius: 4,
  },
})
