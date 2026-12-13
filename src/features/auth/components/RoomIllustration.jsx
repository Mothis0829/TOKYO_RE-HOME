import React from 'react';

export default function RoomIllustration() {
  return <svg className="room-scene" viewBox="0 0 170 205" aria-hidden="true">
    <path fill="#dfdcce" d="M1 204V85a84 84 0 0 1 168 0v119z" />
    <circle cx="123" cy="54" r="15" fill="#c6b99c" />
    <path d="M24 177h122" stroke="#344265" />
    <g fill="#84694c"><path d="M43 125h82v6H43zM48 131h4v46h-4zM117 131h4v46h-4z" /></g>
    <g stroke="#344265"><path d="M64 82h12l6 17H58z" fill="#f4f1e9" /><path d="M70 99v24" fill="none" /></g>
    <ellipse cx="70" cy="123" rx="8" ry="2" fill="#344265" />
    <path fill="#ada185" d="M92 118h26v7H92z"/><path fill="#354365" d="M94 111h22v7H94z"/><path fill="#c6b99c" d="M93 105h23v6H93z"/>
  </svg>;
}
