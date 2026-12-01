import {
  Disc3,
  Globe,
  Link2,
  Music,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {addPlaylistTrack, fetchPlaylistTracks} from '../services/memberService.ts';
import {SongTrackRecord} from '../types.ts';
import {PopupDialog} from './PopupDialog.tsx';

interface MusicPlaylistModalProps {
  open: boolean;
  memberToken: string | null;
  onClose: () => void;
}

export function MusicPlaylistModal({
  open,
  memberToken,
  onClose,
}: MusicPlaylistModalProps) {
  const [tracks, setTracks] = useState<SongTrackRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.75);

  const [mode, setMode] = useState<'url' | 'upload'>('url');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [uploadDataUrl, setUploadDataUrl] = useState('');
  const [coverColor, setCoverColor] = useState('#2874F0');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ok: boolean; text: string} | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadTracks = async () => {
    setLoading(true);
    try {
      const res = await fetchPlaylistTracks();
      setTracks(res.tracks);
      if (!activeId && res.tracks[0]) {
        setActiveId(res.tracks[0].id);
      }
    } catch {
      // keep existing
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void loadTracks();
    }
  }, [open]);

  const currentTrack = tracks.find((t) => t.id === activeId) || tracks[0] || null;

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !currentTrack) return;
    el.volume = volume;
  }, [volume, currentTrack]);

  const handleTogglePlay = (track?: SongTrackRecord) => {
    const el = audioRef.current;
    if (!el) return;
    const target = track || currentTrack;
    if (!target) return;

    if (target.id !== activeId) {
      setActiveId(target.id);
      el.src = target.audioUrl;
      void el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      return;
    }

    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      if (!el.src) el.src = target.audioUrl;
      void el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  const handleStep = (dir: 1 | -1) => {
    if (tracks.length === 0) return;
    const idx = tracks.findIndex((t) => t.id === (currentTrack?.id || ''));
    const nextIdx = (Math.max(0, idx) + dir + tracks.length) % tracks.length;
    handleTogglePlay(tracks[nextIdx]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      setFeedback({ok: false, text: 'Please select an audio file under 4.5 MB.'});
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadDataUrl(reader.result);
        if (!title.trim()) {
          setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 50));
        }
        setFeedback({ok: true, text: `Loaded "${file.name}". Ready to add!`});
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddSong = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const sourceUrl = mode === 'upload' ? uploadDataUrl : audioUrl.trim();
    if (!sourceUrl) {
      setFeedback({
        ok: false,
        text: mode === 'upload' ? 'Please choose an audio file first.' : 'Please paste an HTTPS/HTTP MP3 or audio link.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await addPlaylistTrack(memberToken, {
        title: title.trim(),
        artist: artist.trim() || 'Rainaksh Member',
        sourceType: mode,
        audioUrl: sourceUrl,
        coverColor,
      });
      setTracks((prev) => [res.track, ...prev]);
      setActiveId(res.track.id);
      setTitle('');
      setAudioUrl('');
      setUploadDataUrl('');
      setFeedback({ok: true, text: res.message});
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to add track.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PopupDialog
      open={open}
      onClose={onClose}
      title="Online Song Playlist & Audio Uploader"
      subtitle="Add audio URLs, upload MP3/WAV/OGG tracks, and listen live across RAINAKSH WORLD"
      maxWidthClass="max-w-4xl"
      headerAccent="orange"
    >
      <div className="p-3 sm:p-5 space-y-4 text-slate-800">
        <audio
          ref={audioRef}
          onEnded={() => handleStep(1)}
          onError={() => setIsPlaying(false)}
          className="hidden"
        />

        {/* Now Playing Console */}
        {currentTrack && (
          <div className="fk-plus-banner p-4 rounded-2xl text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-md">
            <div className="flex items-center gap-3 min-w-0">
              <div
                style={{backgroundColor: currentTrack.coverColor}}
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border border-white/30 transition-transform ${
                  isPlaying ? 'scale-105 ring-2 ring-[#FFE500]' : ''
                }`}
              >
                <Disc3 className="w-6 h-6 text-[#FFE500]" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-sky-300">
                  {isPlaying ? 'Now Playing Live' : 'Ready to Play'} · {currentTrack.sourceType.toUpperCase()}
                </div>
                <div className="font-display font-extrabold text-sm sm:text-base truncate">
                  {currentTrack.title}
                </div>
                <div className="text-xs text-slate-300 truncate">
                  {currentTrack.artist} · Added by {currentTrack.addedBy}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2">
              <div className="flex items-center gap-1.5 mr-2">
                <Volume2 className="w-4 h-4 text-slate-300" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Playlist Volume"
                  className="w-16 accent-[#FFE500]"
                />
              </div>
              <button
                type="button"
                onClick={() => handleStep(-1)}
                className="btn-3d-white w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                aria-label="Previous song"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleTogglePlay()}
                className="btn-3d-yellow w-11 h-11 rounded-full flex items-center justify-center font-bold cursor-pointer"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => handleStep(1)}
                className="btn-3d-white w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                aria-label="Next song"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Add / Upload New Track Form */}
        <form
          onSubmit={handleAddSong}
          className="fk-card p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Music className="w-4 h-4 text-[#FB641B]" />
              <span>Add Song by Online URL or Upload File</span>
            </h3>
            <div className="flex flex-wrap gap-1.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setMode('url')}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  mode === 'url' ? 'btn-3d-blue' : 'btn-3d-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Online URL</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('upload')}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  mode === 'upload' ? 'btn-3d-orange' : 'btn-3d-white'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Audio</span>
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-2.5 rounded-lg text-xs font-semibold ${
                feedback.ok
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border border-rose-200 text-rose-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Song Title *"
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Artist / Singer"
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
            <div className="flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-slate-600">Theme</span>
              <input
                type="color"
                value={coverColor}
                onChange={(e) => setCoverColor(e.target.value)}
                className="w-7 h-6 rounded cursor-pointer border-0"
              />
            </div>
          </div>

          {mode === 'url' ? (
            <input
              type="url"
              value={audioUrl}
              onChange={(e) => setAudioUrl(e.target.value)}
              placeholder="https://example.com/song.mp3"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          ) : (
            <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-slate-300 bg-white hover:border-[#FB641B] text-xs font-semibold text-slate-700 cursor-pointer">
              <Upload className="w-4 h-4 text-[#FB641B]" />
              <span>Choose MP3 / WAV / OGG / M4A File (Max 4.5 MB)</span>
              <input
                type="file"
                accept="audio/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-3d-blue px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{submitting ? 'Adding to Playlist...' : 'Add to Online Playlist'}</span>
          </button>
        </form>

        {/* Online Track Listing */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#2874F0]" />
              <span>Online Community Playlist ({tracks.length} Tracks)</span>
            </span>
            {loading && <span className="text-slate-500">Refreshing...</span>}
          </div>

          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {tracks.map((track) => {
              const active = track.id === currentTrack?.id;
              return (
                <div
                  key={track.id}
                  className={`fk-card fk-card-hover p-2.5 flex items-center justify-between gap-3 ${
                    active ? 'ring-2 ring-[#2874F0] bg-blue-50/75' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePlay(track)}
                      style={{backgroundColor: track.coverColor}}
                      className="w-9 h-9 rounded-lg text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {active && isPlaying ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4 ml-0.5" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{track.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {track.artist} · {track.sourceType.toUpperCase()} · By {track.addedBy}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0">
                    {track.durationLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </PopupDialog>
  );
}
