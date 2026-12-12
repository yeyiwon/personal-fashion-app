/** Display the exported artwork at an optical size without changing its seven strokes. */
export function BelloSymbol() {
  return <svg className="bello-symbol" viewBox="84 65 152 94" width="30" height="24" aria-hidden="true" focusable="false">
    <image href="/brand/playful.svg" x="0" y="0" width="320" height="235"/>
  </svg>;
}

// Approved 12-05: without a photo the profile entry is the bello glasses (MY opens from the profile, not a tab).
export function ProfilePortrait({photo}:{photo:string}) {
  return photo ? <img className="profile-photo" src={photo} alt=""/> :
    <span className="profile-pearl" aria-hidden="true"><BelloSymbol/></span>;
}
