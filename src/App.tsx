/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, Modality } from "@google/genai";
import { 
  AudioLines, 
  Download, 
  Play, 
  Pause, 
  RotateCcw, 
  Settings2, 
  Volume2, 
  Info,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';

// --- Constants & Types ---

const PREBUILT_VOICES = [
  { id: 'Kore', name: 'Kore', label: 'Hluboký & Klidný', gender: 'Mužský' },
  { id: 'Fenrir', name: 'Fenrir', label: 'Silný & Charismatický', gender: 'Mužský' },
  { id: 'Puck', name: 'Puck', label: 'Jasný & Energický', gender: 'Ženský' },
  { id: 'Zephyr', name: 'Zephyr', label: 'Jemný & Přátelský', gender: 'Ženský' },
  { id: 'Charon', name: 'Charon', label: 'Vážný & Úřední', gender: 'Mužský' },
];

const SAMPLE_RATE = 24000;

interface AudioState {
  blob: Blob | null;
  url: string | null;
  isPlaying: boolean;
  isGenerating: boolean;
  error: string | null;
}

// --- App Component ---

export default function App() {
  const [text, setText] = useState('Dobrý den! Jsem vaše realistická česká umělá inteligence. Napište sem jakýkoliv text a já ho pro vás přečtu s přirozeným hlasem a intonací.');
  const [voice, setVoice] = useState(PREBUILT_VOICES[0]);
  const [audioState, setAudioState] = useState<AudioState>({
    blob: null,
    url: null,
    isPlaying: false,
    isGenerating: false,
    error: null,
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const handleGenerate = async () => {
    if (!text.trim()) {
      setAudioState(prev => ({ ...prev, error: 'Prosím, zadejte nějaký text.' }));
      return;
    }

    setAudioState(prev => ({ ...prev, isGenerating: true, error: null }));

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-tts-preview",
        contents: [{ 
          parts: [{ 
            text: `Speak in Czech language clearly and naturally: ${text}` 
          }] 
        }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice.id as any },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      
      if (!base64Audio) {
        throw new Error('Nepodařilo se vygenerovat zvukovou stopu.');
      }

      // Convert PCM to WAV for better browser support and downloading
      const binaryString = atob(base64Audio);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // Since the API returns raw PCM with specific sample rate, we should wrap it in a WAV header
      const wavHeader = createWavHeader(bytes.length, SAMPLE_RATE);
      const wavData = new Uint8Array(wavHeader.length + bytes.length);
      wavData.set(wavHeader);
      wavData.set(bytes, wavHeader.length);

      const blob = new Blob([wavData], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);

      setAudioState({
        blob,
        url,
        isPlaying: false,
        isGenerating: false,
        error: null,
      });

    } catch (error) {
      console.error('Generation error:', error);
      setAudioState(prev => ({ 
        ...prev, 
        isGenerating: false, 
        error: 'Nastala chyba při generování. Zkuste to prosím znovu.' 
      }));
    }
  };

  const togglePlayback = () => {
    if (!audioRef.current) return;
    
    if (audioState.isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
    setAudioState(prev => ({ ...prev, isPlaying: !prev.isPlaying }));
  };

  const handleDownload = () => {
    if (!audioState.url) return;
    const link = document.createElement('a');
    link.href = audioState.url;
    link.download = `cesky-hlas-${voice.id.toLowerCase()}-${Date.now()}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Helper: Create WAV Header
  function createWavHeader(dataLength: number, sampleRate: number) {
    const buffer = new ArrayBuffer(44);
    const view = new DataView(buffer);

    // RIFF identifier
    writeString(view, 0, 'RIFF');
    // file length
    view.setUint32(4, 36 + dataLength, true);
    // RIFF type
    writeString(view, 8, 'WAVE');
    // format chunk identifier
    writeString(view, 12, 'fmt ');
    // format chunk length
    view.setUint32(16, 16, true);
    // sample format (raw PCM)
    view.setUint16(20, 1, true);
    // channel count
    view.setUint16(22, 1, true);
    // sample rate
    view.setUint32(24, sampleRate, true);
    // byte rate (sample rate * block align)
    view.setUint32(28, sampleRate * 2, true);
    // block align (channel count * bytes per sample)
    view.setUint16(32, 2, true);
    // bits per sample
    view.setUint16(34, 16, true);
    // data chunk identifier
    writeString(view, 36, 'data');
    // data chunk length
    view.setUint32(40, dataLength, true);

    return new Uint8Array(buffer);
  }

  function writeString(view: DataView, offset: number, string: string) {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  }

  return (
    <div className="min-h-screen bg-[#E6E6E6] flex items-center justify-center p-4 md:p-8 font-sans selection:bg-orange-200">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-4xl bg-[#151619] text-white rounded-2xl shadow-2xl overflow-hidden border border-white/5"
      >
        {/* Top Header / Status Bar */}
        <div className="px-6 py-4 border-bottom border-white/10 flex items-center justify-between bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-orange-500 flex items-center justify-center shadow-lg shadow-orange-500/20">
              <AudioLines className="w-5 h-5 text-black" />
            </div>
            <div>
              <h1 className="font-bold text-lg tracking-tight uppercase">AI Voice Studio</h1>
              <p className="text-[10px] text-white/40 uppercase tracking-widest font-mono">Czech Premium Synthesis v2.4</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-end">
              <span className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Stav Systému</span>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <span className="text-xs font-mono text-green-500 uppercase">Online</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Panel: Input & Settings */}
          <div className="lg:col-span-12 p-8 lg:p-10 space-y-8">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-[11px] uppercase tracking-[0.2em] text-white/50 font-bold flex items-center gap-2">
                  <div className="w-1 h-3 bg-orange-500 rounded-full" />
                  Vstupní Text (Česky)
                </label>
                <span className="text-[10px] font-mono text-white/30">{text.length} / 5000 znaků</span>
              </div>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Zadejte text pro mluvené slovo..."
                className="w-full h-48 bg-white/[0.03] border border-white/10 rounded-xl p-5 text-white/90 focus:outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/50 transition-all resize-none font-sans text-lg leading-relaxed placeholder:text-white/20"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Voice Selection */}
              <div className="space-y-4">
                <label className="text-[11px] uppercase tracking-[0.2em] text-white/50 font-bold flex items-center gap-2">
                  <Settings2 className="w-3 h-3" />
                  Výběr Hlasu
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {PREBUILT_VOICES.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setVoice(v)}
                      className={cn(
                        "w-full flex items-center justify-between p-4 rounded-xl border transition-all group",
                        voice.id === v.id 
                          ? "bg-orange-500 border-orange-500 text-black shadow-lg shadow-orange-500/20" 
                          : "bg-white/[0.03] border-white/10 text-white/60 hover:border-white/30"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "w-8 h-8 rounded-lg flex items-center justify-center",
                          voice.id === v.id ? "bg-black/10" : "bg-white/5"
                        )}>
                          <Volume2 className="w-4 h-4" />
                        </div>
                        <div className="text-left">
                          <p className="font-bold text-sm">{v.name}</p>
                          <p className={cn(
                            "text-[10px] uppercase font-mono tracking-wider opacity-60",
                            voice.id === v.id ? "text-black" : "text-white/50"
                          )}>{v.label}</p>
                        </div>
                      </div>
                      <span className={cn(
                        "text-[9px] uppercase tracking-widest px-2 py-1 rounded-md border",
                        voice.id === v.id ? "border-black/20" : "border-white/10"
                      )}>
                        {v.gender}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Controls & Action */}
              <div className="flex flex-col justify-between space-y-8">
                <div className="space-y-6">
                  <div className="p-4 rounded-xl bg-orange-500/5 border border-orange-500/10 flex gap-4">
                    <Info className="w-5 h-5 text-orange-500 shrink-0" />
                    <p className="text-sm text-white/60 leading-snug">
                      Naše realistické hlasy využívají nejnovější modely k imitaci lidské intonace v českém jazyce. Ideální pro audioknihy, videa či prezentace.
                    </p>
                  </div>

                  {audioState.error && (
                    <motion.div 
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex gap-4 text-red-400 items-center"
                    >
                      <AlertCircle className="w-5 h-5 shrink-0" />
                      <p className="text-sm">{audioState.error}</p>
                    </motion.div>
                  )}
                </div>

                <div className="space-y-4">
                  <button
                    onClick={handleGenerate}
                    disabled={audioState.isGenerating}
                    className={cn(
                      "w-full h-16 rounded-2xl font-bold text-lg uppercase tracking-widest flex items-center justify-center gap-3 shadow-2xl transition-all active:scale-95 group overflow-hidden relative",
                      audioState.isGenerating
                        ? "bg-white/5 text-white/30 cursor-not-allowed"
                        : "bg-white text-black hover:bg-orange-500"
                    )}
                  >
                    {audioState.isGenerating ? (
                      <>
                        <Loader2 className="w-6 h-6 animate-spin" />
                        Generuji...
                      </>
                    ) : (
                      <>
                        <AudioLines className="w-6 h-6 group-hover:scale-110 transition-transform" />
                        Vygenerovat Hlas
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Player: Active session */}
          <AnimatePresence>
            {audioState.url && (
              <motion.div 
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="lg:col-span-12 bg-white/[0.04] border-t border-white/10 p-6"
              >
                <div className="max-w-px flex flex-col md:flex-row items-center gap-10">
                  <div className="flex items-center gap-6 grow w-full">
                    <button
                      onClick={togglePlayback}
                      className="w-16 h-16 rounded-full bg-orange-500 flex items-center justify-center text-black hover:scale-105 active:scale-95 transition-all shadow-xl shadow-orange-500/30"
                    >
                      {audioState.isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 ml-1 fill-current" />}
                    </button>
                    
                    <div className="grow space-y-2">
                       <div className="flex items-center justify-between text-[11px] font-mono text-white/40 mb-1">
                        <span>PŘEHRÁVÁNÍ</span>
                        <span>{voice.name.toUpperCase()} / CZ_SYNTH</span>
                      </div>
                      <div className="h-1 bg-white/10 rounded-full overflow-hidden flex items-center">
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: audioState.isPlaying ? '100%' : '5%' }}
                          transition={{ duration: 5, ease: "linear" }}
                          className="h-full bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.5)]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full md:w-auto">
                    <button 
                      onClick={() => {
                        if(audioRef.current) {
                          audioRef.current.currentTime = 0;
                          audioRef.current.play();
                          setAudioState(p => ({ ...p, isPlaying: true }));
                        }
                      }}
                      className="p-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] transition-colors group flex items-center gap-3"
                    >
                      <RotateCcw className="w-5 h-5 text-white/60 group-hover:text-white" />
                      <span className="text-xs font-bold uppercase tracking-wider text-white/60 hidden md:inline">Restartovat</span>
                    </button>

                    <button 
                      onClick={handleDownload}
                      className="p-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-black flex items-center gap-3 flex-1 md:grow-0 transition-all active:scale-95 font-bold"
                    >
                      <Download className="w-5 h-5" />
                      <span className="text-xs uppercase tracking-wider whitespace-nowrap">Stáhnout Audio</span>
                    </button>
                  </div>
                </div>
                
                <audio 
                  ref={audioRef}
                  src={audioState.url} 
                  onEnded={() => setAudioState(prev => ({ ...prev, isPlaying: false }))}
                  className="hidden"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Background Decor */}
      <div className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_50%_0%,#ffffff_0%,#E6E6E6_100%)] opacity-50" />
      <div className="fixed bottom-10 left-10 text-[10px] uppercase tracking-[0.4em] font-mono text-black/20 pointer-events-none select-none hidden lg:block">
        Analog Fidelity / Digital Soul
      </div>
    </div>
  );
}
