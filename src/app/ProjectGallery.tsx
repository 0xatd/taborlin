'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import styles from './ProjectGallery.module.css';

const folder = '/product-screenshots/archive/';
const projects = [
  {
    id: 'spatix',
    name: 'Spatix',
    alt: 'A San Francisco heatmap in the Spatix map editor',
    image: folder + 'spatix.webp',
  },
  {
    id: 'omarchy',
    name: 'Omarchy Desktop & Linux Server',
    alt: 'Six desktop wallpapers, from a starry sky and ocean waves to a rocket launch and a city under an orange moon',
    image: folder + 'omarchy.webp',
  },
  {
    id: 'chess',
    name: 'MyChessCoach',
    alt: 'An interactive chess lesson on the Queen Bait Cold Open',
    image: folder + 'chess.webp',
  },
  {
    id: 'athens',
    name: 'Athens forecast',
    alt: 'A video presenter walks through a seven-day forecast for Athens',
    image: folder + 'athens.webp',
    video: folder + 'athens.mp4',
  },
  {
    id: 'soshi',
    name: 'Soshi',
    alt: 'Soshi’s social publishing approval queue',
    image: '/product-screenshots/soshi.png',
  },
  {
    id: 'studio',
    name: 'Studio · Production workspace',
    alt: 'The Studio start screen for creating a new production',
    image: folder + 'studio.webp',
  },
  {
    id: 'champion',
    name: 'Champion',
    alt: 'The Champion sales research homepage',
    image: '/product-screenshots/champion.png',
  },
  { id: 'sharp', name: 'Sharp', alt: 'Sharp’s prediction market scanner', image: folder + 'sharp.webp' },
];

export default function ProjectGallery() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [playVideo, setPlayVideo] = useState(false);
  const [index, setIndex] = useState<number | null>(null);
  const selected = index === null ? null : projects[index];
  function move(step: number) {
    setPlayVideo(false);
    setIndex((i) => ((i ?? 0) + step + projects.length) % projects.length);
  }

  return (
    <>
      <div className={styles.tiles} role="group" aria-label="Sunset project gallery">
        {projects.map((project, i) => (
          <button
            type="button"
            key={project.id}
            className={styles[project.id]}
            aria-label={'View ' + project.name + (project.video ? ' video' : '')}
            aria-haspopup="dialog"
            onClick={() => {
              setPlayVideo(Boolean(project.video));
              setIndex(i);
              dialog.current?.showModal();
            }}
          >
            <span className={styles.frame}>
              <Image src={project.image} fill alt="" unoptimized />
            </span>
            {project.video && (
              <span className={styles.play} aria-hidden="true">
                ▶
              </span>
            )}
            <span className={styles.caption}>{project.name}</span>
          </button>
        ))}
      </div>
      <dialog
        className={styles.viewer}
        ref={dialog}
        aria-label="Project gallery"
        onClose={() => setIndex(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).tagName === 'VIDEO') return;
          if (e.key === 'ArrowLeft') move(-1);
          if (e.key === 'ArrowRight') move(1);
        }}
      >
        <div className={styles.toolbar}>
          <h3 aria-live="polite">{selected?.name}</h3>
          <span>
            {(index ?? 0) + 1} / {projects.length}
          </span>
          <button onClick={() => move(-1)} aria-label="Previous project">
            ←
          </button>
          <button onClick={() => move(1)} aria-label="Next project">
            →
          </button>
          <button onClick={() => dialog.current?.close()} aria-label="Close gallery">
            ×
          </button>
        </div>
        {selected && (
          <div className={selected.id === 'omarchy' ? styles.banner : styles.stage}>
            {selected.video ? (
              <video
                controls
                autoPlay={playVideo}
                playsInline
                preload="metadata"
                src={selected.video}
                poster={selected.image}
                aria-label={selected.alt}
              >
                <track
                  default
                  kind="captions"
                  src={folder + 'athens.vtt'}
                  srcLang="en"
                  label="English"
                />
              </video>
            ) : (
              <Image src={selected.image} alt={selected.alt} unoptimized fill />
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
