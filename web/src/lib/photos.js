// Настоящие фото машин и подписи авторов
import { useEffect, useState } from 'react';
import { api } from './api.js';
import { getState } from './store.js';

// Пример кузова, если для модели клиента фото нет
export const REP = {
  mini: ['Chevrolet', 'Spark'], sedan: ['Chevrolet', 'Malibu'], crossover: ['Chevrolet', 'Tracker'],
  suv: ['Toyota', 'Land Cruiser 300'], minivan: ['Kia', 'Carnival'], pickup: ['Toyota', 'Hilux'],
};
export const inCatalog = (brand, model) => Boolean(getState().catalog?.brands.some((b) => b.name === brand && b.models.some(([m]) => m === model)));
export const photoUrl = (brand, model) => `/car-photo?b=${encodeURIComponent(brand)}&m=${encodeURIComponent(model)}&v=${getState().me?.photoVersion || 1}`;

let cache = new Map(), job = null, at = 0;
export const resetCredits = () => { cache = new Map(); at = 0; job = null; };

// Автор и лицензия фото модели: этого требует лицензия снимков
export function useCredit(key) {
  const [text, setText] = useState('');
  useEffect(() => {
    let alive = true;
    setText('');
    if (!key) return undefined;
    (async () => {
      if (!cache.has(key) && Date.now() - at > 2000) {
        at = Date.now();
        job = api('/photo-credits').then((list) => { cache = new Map(list.map((c) => [c.key, c])); }).catch(() => {});
      }
      await job;
      const c = cache.get(key);
      if (alive) setText(c ? `© ${c.author}, ${c.license}` : '');
    })();
    return () => { alive = false; };
  }, [key]);
  return text;
}

export function compress(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onerror = () => reject(Object.assign(new Error('photo'), { code: 'bad_photo' }));
    img.onload = () => {
      const k = Math.min(1, 1100 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * k); canvas.height = Math.round(img.height * k);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      let quality = .82, data = canvas.toDataURL('image/jpeg', quality);
      while (data.length > 1_000_000 && quality > .3) data = canvas.toDataURL('image/jpeg', (quality -= .12));
      URL.revokeObjectURL(url);
      resolve(data);
    };
    img.src = url;
  });
}
