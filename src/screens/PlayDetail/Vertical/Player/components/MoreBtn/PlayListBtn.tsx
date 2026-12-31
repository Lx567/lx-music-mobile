import { memo, useRef } from 'react'
import Btn from './Btn'
import PlayListPopup, { type PlayListPopupType } from './PlayListPopup'

export default memo(() => {
  const popupRef = useRef<PlayListPopupType>(null)

  const handleOpenPlayList = () => {
    popupRef.current?.show()
  }

  return (
    <>
      <Btn icon="menu" onPress={handleOpenPlayList} />
      <PlayListPopup ref={popupRef} />
    </>
  )
})
