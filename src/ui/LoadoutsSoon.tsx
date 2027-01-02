import himeko from '../assets/soon/himeko.webp'
import pompom from '../assets/soon/pompom.webp'
import screwllum from '../assets/soon/screwllum.webp'

/** The Loadouts tab of a game whose loadouts aren't built yet. The stickers are HSR's own (from its wiki). */
export function LoadoutsSoon({ title }: { title: string }) {
  return (
    <div className="loadouts-soon">
      <div className="loadouts-soon-box">
        <div className="loadouts-soon-crew" aria-hidden="true">
          <img src={pompom} alt="" />
          <img src={himeko} alt="" />
          <img src={screwllum} alt="" />
        </div>
        <h2>{title}</h2>
        <p className="muted">The Astral Express crew is still working on this one.</p>
      </div>
    </div>
  )
}
