import React, { useRef } from 'react';
import { defaultAvatar, makeThumbnail } from '../avatar';

export default function PersonalFields({ values, change, setReading, report }) {
  const selection = useRef(0);
  async function pick(event) {
    const file = event.target.files[0];
    if (!file) return;
    const current = ++selection.current;
    setReading(true);
    report('');
    try {
      const thumbnail = await makeThumbnail(file);
      if (current === selection.current) change('avatar', thumbnail);
    } catch (error) {
      if (current === selection.current) report('Choose a valid JPG, PNG or WebP photo under 8 MB.');
    } finally {
      if (current === selection.current) setReading(false);
    }
  }
  return <>
    <div className="photo">
      <img width="56" height="56" alt="Profile picture preview" src={values.avatar || defaultAvatar(values.gender)} />
      <label>Profile picture<span className="file-control">Choose photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} /></span></label>
    </div>
    {values.privateReady !== false && <><label>Gender<select value={values.gender} onChange={e => change('gender', e.target.value)}>
      <option value="prefer_not_to_say">Prefer not to say</option>
      <option value="male">Male</option><option value="female">Female</option>
    </select></label>
    <label>Address <small>(optional)</small><input autoComplete="street-address" maxLength={240}
      value={values.address} onChange={e => change('address', e.target.value)} /></label></>}
  </>;
}
