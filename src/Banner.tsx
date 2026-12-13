import type { Pack } from './types'
import { useLanguage } from './i18n'

// Only one axis overflows when fitting an image to the banner. Moving both
// coordinates together lets the same slider work for tall and panoramic photos.
export function Banner({ src, position = 50 }: { src: string, position?: number }) {
  return <img className="banner" src={src} alt="" style={{ objectPosition: position + '% ' + position + '%' }}/>
}

export function PackCover({ pack }: { pack: Pack }) {
  return pack.banner ? <Banner src={pack.banner} position={pack.bannerPosition}/>
    : <img className="cover" src={'./' + pack.cover + '.svg'} alt=""/>
}

export function BannerPreview({ src, position, change }: {
  src: string, position: number, change: (position: number) => void
}) {
  const { t } = useLanguage()
  return <div className="bannerPreview">
    <Banner src={src} position={position}/>
    <label>{t.bannerPosition}
      <input type="range" min={0} max={100} value={position} onChange={e => change(Number(e.target.value))}/>
    </label>
  </div>
}
