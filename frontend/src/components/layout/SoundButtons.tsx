import { play, setPrefs, useSoundPrefs } from '../../lib/sound'

// Encender o apagar la música y los efectos desde cualquier pantalla
export default function SoundButtons() {
  const { effects, music } = useSoundPrefs()
  return (
    <div className="sound-buttons">
      <button
        className={music ? '' : 'sound-off'}
        aria-pressed={music}
        aria-label="Música"
        title={music ? 'Apagar la música' : 'Encender la música'}
        onClick={() => setPrefs({ music: !music })}
      >
        🎵
      </button>
      <button
        aria-pressed={effects}
        aria-label="Efectos de sonido"
        title={effects ? 'Apagar los efectos de sonido' : 'Encender los efectos de sonido'}
        onClick={() => {
          setPrefs({ effects: !effects })
          if (!effects) window.setTimeout(() => play('ok'), 60)
        }}
      >
        {effects ? '🔊' : '🔇'}
      </button>
    </div>
  )
}
