// THEME REGISTRY — every scene ("bối cảnh") plugs in here.
// Contract (see playroom.js for a full implementation):
//   key, name, tagline, preview[4 colours], palette{ink,inkSoft,cream,wood,red,blue,yellow,green,dots[]}, swatches[], ui{accent,accentInk,glass,ink}
//   buildEnvironment(scene, renderer) -> { floor, setSun(az,el,intensity), update(dt,elapsed,paused,motes), dispose() }
//   toys{ type: {label, icon, props, fields, build(props)} }, defaultToys(), randomSpot()
//   backgrounds{ name:{label, draw(c,w,h,t)} }  (must include 'paper' and 'endpaper')
//   arts{ name:{label, draw(c,980,596,t)} }, stickers{ name:{label, draw(c,w,h,a,b,t)} }
//   defaultDoc(theme) -> full document
import playroom from './playroom.js';

export const THEMES = {
  playroom,
  sea: { key: 'sea', name: 'Du lịch biển', tagline: 'Bãi cát, sóng vỗ, vỏ sò, phao bơi', preview: ['#f3dcae', '#29b6d8', '#ff7a59', '#ffffff'], comingSoon: true },
  nature: { key: 'nature', name: 'Thiên nhiên', tagline: 'Rừng, sông, núi — gỗ rêu và nắng sớm', preview: ['#3f6b3a', '#8fbf6a', '#5aa6c8', '#d9c48f'], comingSoon: true },
};
export const getTheme = k => (THEMES[k] && !THEMES[k].comingSoon ? THEMES[k] : THEMES.playroom);
