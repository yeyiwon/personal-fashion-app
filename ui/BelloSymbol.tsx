import {PiUser} from 'react-icons/pi';
/** Display the exported artwork at an optical size without changing its seven strokes. */
export function BelloSymbol() {
  return <svg className="bello-symbol" viewBox="84 65 152 94" width="30" height="24" aria-hidden="true" focusable="false">
    <image href="/brand/playful.svg" x="0" y="0" width="320" height="235"/>
  </svg>;
}

// Without a photo the profile shows a person, not the bello mark: the mark already means "bello" in the Dock,
// the conversation and the workspace, and a fourth bello that opens MY was ambiguous.
export function ProfilePortrait({photo}:{photo:string}) {
  return photo ? <img className="profile-photo" src={photo} alt=""/> :
    <span className="profile-pearl profile-person" aria-hidden="true"><PiUser/></span>;
}
