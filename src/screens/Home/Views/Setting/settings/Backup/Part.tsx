import { memo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import Button from '../../components/Button'
import { useI18n } from '@/lang'
import { toast } from '@/utils/tools'
import { getListCloudSyncConfig, uploadPlayListToGitee } from '@/core/listCloudSync'
import ListImportExport, { type ListImportExportType } from './ListImportExport'
import ListCloudUploadModal, { type ListCloudUploadModalType } from './ListCloudUploadModal'

export default memo(() => {
  const t = useI18n()
  const listImportExportRef = useRef<ListImportExportType>(null)
  const cloudModalRef = useRef<ListCloudUploadModalType>(null)
  const [uploading, setUploading] = useState(false)

  const handleQuickUpload = async() => {
    if (uploading) return
    const cfg = await getListCloudSyncConfig()
    if (!cfg.token) {
      cloudModalRef.current?.show()
      return
    }
    setUploading(true)
    toast('正在打包并上传歌单到 Gitee...')
    try {
      const res = await uploadPlayListToGitee()
      toast(`云端上传成功：${res.listCount} 个列表 / ${res.songCount} 首`, 'long')
    } catch (err: any) {
      toast(`云端上传失败：${err?.message ?? String(err)}`, 'long')
    } finally {
      setUploading(false)
    }
  }

  return (
    <>
      <SubTitle title={t('setting_backup_part')}>
        <View style={styles.list}>
          <Button onPress={() => { listImportExportRef.current?.import() }}>{t('setting_backup_part_import_list')}</Button>
          <Button onPress={() => { listImportExportRef.current?.export() }}>{t('setting_backup_part_export_list')}</Button>
          <Button
            disabled={uploading}
            onPress={() => { void handleQuickUpload() }}
            onLongPress={() => { cloudModalRef.current?.show() }}
          >
            {uploading ? '上传中...' : '上传云端'}
          </Button>
        </View>
      </SubTitle>
      <ListImportExport ref={listImportExportRef} />
      <ListCloudUploadModal ref={cloudModalRef} />
    </>
  )
})

const styles = StyleSheet.create({
  list: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 8,
  },
})
