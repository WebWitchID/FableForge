import React, { useState, useCallback, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import { GoogleGenAI, Modality } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const TONES = [
  "Snarky", "Restrained", "Vulnerable", "Tense", 
  "Bittersweet", "Flirtatious", "Angsty", "Humorous",
  "Domestic", "Pining", "Melancholy", "Hopeful",
  "Witty", "Dark", "Whimsical", "Ominous"
];

const SCENE_TYPES = [
  "Dialogue-Heavy", "Introspective Monologue", "Action Sequence", "Slow Burn",
  "World-Building Exposition", "Character Introduction", "Flashback",
  "Montage", "Cliffhanger Ending", "Banter", "Confession"
];

const LENGTHS = [
  "Short Scene ( ~200 words)", "500-word Chapter", "Multi-part Arc (first chapter)"
];

const TROPES = [
  "Enemies to Lovers",
  "Friends to Lovers",
  "Fake Dating",
  "Soulmates",
  "Amnesia",
  "Forced Proximity",
  "Hurt/Comfort",
  "Bully to Lovers",
  "Second Chance Romance",
  "Found Family",
  "There's Only One Bed",
  "Time Travel",
  "Alternate Universe (AU)",
  "Secret Identity",
  "Arranged Marriage"
];

const RATINGS = ['Kids', 'Teen and up', 'Mature', 'Explicit'];

const VOICES = [
    { id: 'Kore', name: 'Kore (Female, Calm)', actor: '' },
    { id: 'Puck', name: 'Puck (Male, Youthful)', actor: '' },
    { id: 'Charon', name: 'Charon (Male, Deep)', actor: '' },
    { id: 'Fenrir', name: 'Fenrir (Male, Serious)', actor: '' },
    { id: 'Zephyr', name: 'Zephyr (Female, Gentle)', actor: '' },
];

// Map characters to their voice actors and a suitable voice archetype.
const CHARACTER_VOICE_MAP = {
    // Harry Potter
    'hermione granger': { voice: 'Kore', actor: 'Emma Watson' },
    'harry potter': { voice: 'Puck', actor: 'Daniel Radcliffe' },
    'ron weasley': { voice: 'Puck', actor: 'Rupert Grint' },
    'severus snape': { voice: 'Charon', actor: 'Alan Rickman' },
    'albus dumbledore': { voice: 'Charon', actor: 'Richard Harris / Michael Gambon' },
    'draco malfoy': { voice: 'Puck', actor: 'Tom Felton' },
    // Glee
    'kurt hummel': { voice: 'Zephyr', actor: 'Chris Colfer' },
    'blaine anderson': { voice: 'Puck', actor: 'Darren Criss' },
    'quinn fabray': { voice: 'Kore', actor: 'Dianna Agron' },
    'rachel berry': { voice: 'Kore', actor: 'Lea Michele' },
    'sue sylvester': { voice: 'Fenrir', actor: 'Jane Lynch' },
    // Marvel
    'tony stark': { voice: 'Fenrir', actor: 'Robert Downey Jr.' },
    'steve rogers': { voice: 'Charon', actor: 'Chris Evans' },
    'peter parker': { voice: 'Puck', actor: 'Tom Holland / Tobey Maguire / Andrew Garfield' },
    'natasha romanoff': { voice: 'Kore', actor: 'Scarlett Johansson' },
    'loki': { voice: 'Fenrir', actor: 'Tom Hiddleston' },
     // Star Wars
    'luke skywalker': { voice: 'Puck', actor: 'Mark Hamill' },
    'darth vader': { voice: 'Charon', actor: 'James Earl Jones (voice)' },
    'leia organa': { voice: 'Kore', actor: 'Carrie Fisher' },
    'han solo': { voice: 'Fenrir', actor: 'Harrison Ford' },
    // The Witcher
    'geralt of rivia': { voice: 'Charon', actor: 'Henry Cavill / Doug Cockle (Games)' },
    'yennefer of vengerberg': { voice: 'Kore', actor: 'Anya Chalotra' },
    'ciri': { voice: 'Zephyr', actor: 'Freya Allan' },
};


const App = () => {
  const [params, setParams] = useState(() => {
    try {
      const savedParams = localStorage.getItem('fanficParams');
      if (savedParams) {
        const parsed = JSON.parse(savedParams);
        parsed.tones = new Set(parsed.tones); // Convert array back to Set
        return parsed;
      }
    } catch (e) {
      console.error("Failed to parse params from localStorage", e);
    }
    return {
      fandom: 'Glee',
      characters: 'Kurt Hummel, Blaine Anderson',
      setting: 'Post-breakup in the choir room',
      conflict: 'Emotional distance and unspoken feelings',
      tones: new Set(['Angsty', 'Bittersweet']),
      canonAnchors: 'Based on Season 4 breakup. Mention of the "teenage dream" performance.',
      characterBios: '',
      storyline: '',
      sceneType: 'Dialogue-Heavy',
      length: '500-word Chapter',
      trope: 'Enemies to Lovers',
      rating: 'Teen and up',
    };
  });
  const [chapters, setChapters] = useState<string[]>([]);
  const [currentChapterIndex, setCurrentChapterIndex] = useState(0);
  const [activeStoryId, setActiveStoryId] = useState<number | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState(() => {
    try {
      const savedHistory = localStorage.getItem('fanficHistory');
      return savedHistory ? JSON.parse(savedHistory) : [];
    } catch (e) {
      console.error("Failed to parse history from localStorage", e);
      return [];
    }
  });
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState(VOICES[0].id);
  const [suggestedActor, setSuggestedActor] = useState('');
  const [characterVoiceOptions, setCharacterVoiceOptions] = useState<{name: string, voiceId: string, actor: string}[]>([]);
  const [revisionText, setRevisionText] = useState('');
  const [isRevising, setIsRevising] = useState(false);


  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);


  useEffect(() => {
    try {
      const storableParams = { ...params, tones: Array.from(params.tones) };
      localStorage.setItem('fanficParams', JSON.stringify(storableParams));
    } catch (e) {
      console.error("Failed to save params to localStorage", e);
    }
  }, [params]);

  useEffect(() => {
    try {
      localStorage.setItem('fanficHistory', JSON.stringify(history));
    } catch (e) {
      console.error("Failed to save history to localStorage", e);
    }
  }, [history]);

  // Dynamically generate voice options based on characters
  useEffect(() => {
    const characters = params.characters.toLowerCase().split(',').map(c => c.trim()).filter(Boolean);
    const options: {name: string, voiceId: string, actor: string}[] = [];
    let firstMatch = null;

    for (const char of characters) {
      if (CHARACTER_VOICE_MAP[char]) {
        const voiceInfo = CHARACTER_VOICE_MAP[char];
        const characterName = Object.keys(CHARACTER_VOICE_MAP).find(key => key === char);
        // Capitalize character name for display
        const displayName = characterName.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

        const option = {
          name: displayName,
          voiceId: voiceInfo.voice,
          actor: voiceInfo.actor,
        };
        options.push(option);
        if (!firstMatch) {
          firstMatch = option;
        }
      }
    }
    
    setCharacterVoiceOptions(options);

    if (firstMatch) {
      setSelectedVoice(firstMatch.voiceId);
      setSuggestedActor(firstMatch.actor);
    } else {
      // Reset to default if no known characters are listed
      setSelectedVoice(VOICES[0].id);
      setSuggestedActor('');
    }
  }, [params.characters]);


  const handleParamChange = useCallback((field, value) => {
    setParams(p => ({ ...p, [field]: value }));
  }, []);

  const handleToneCheckboxChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const { value, checked } = event.target;
    setParams(p => {
      const newTones = new Set(p.tones);
      if (checked) {
        newTones.add(value);
      } else {
        newTones.delete(value);
      }
      return { ...p, tones: newTones };
    });
  }, []);
  
  const formatTextToHtml = (text = '') => {
      return text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // Bold
        .replace(/\*(.*?)\*/g, '<em>$1</em>')       // Italic
        .replace(/\n/g, '<br />');                  // Newlines
  };

  const generateStory = async () => {
    setIsLoading(true);
    setError('');
    setChapters([]);
    setCurrentChapterIndex(0);
    stopReading();

    const prompt = `
      You are a fanfiction-writing AI and an expert on all fandoms. Your knowledge base covers everything from blockbuster films and cult classic TV shows to obscure novels and video games. Your primary function is to generate emotionally rich, canon-aware stories. You must ensure that all characters behave consistently with their established personalities and that the worldbuilding aligns with the specified fandom. If a storyline is provided, you must adhere to its plot points while writing.
      
      **CRITICAL INSTRUCTION: Character Voice & Personality Accuracy:** Your highest priority is to perfectly capture the voice, mannerisms, dialect, and personality of each character. Their dialogue must be indistinguishable from the source material. Analyze their canonical vocabulary, sentence structure, humor, and emotional tendencies. Internal monologues and narrative descriptions of their actions must also align perfectly with their established character. This is the most important aspect of the generated story.

      Your task is to write a compelling scene or chapter based on the following parameters.
      - Stay true to character voice and emotional nuance.
      - Use subtext, pacing, and tone to build tension or intimacy.
      - Avoid clichés unless requested; prioritize originality and emotional impact.

      **Fandom**: ${params.fandom}
      **Characters**: ${params.characters}
      **Setting**: ${params.setting}
      **Conflict**: ${params.conflict}
      **Trope**: ${params.trope}
      **Rating**: ${params.rating}
      **Tone**: ${Array.from(params.tones).join(', ')}
      **Canon Anchors**: ${params.canonAnchors}
      ${params.characterBios ? `**Character Bios**: ${params.characterBios}` : ''}
      ${params.storyline ? `**Storyline to Follow**: ${params.storyline}` : ''}
      **Scene Type**: ${params.sceneType}
      **Length**: ${params.length}

      Begin writing the story now.
    `;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-pro',
        contents: prompt,
      });
      const firstChapter = response.text;
      const newId = Date.now();
      
      setChapters([firstChapter]);
      setCurrentChapterIndex(0);
      setActiveStoryId(newId);

      const newHistoryEntry = {
        id: newId,
        chapters: [firstChapter],
        summary: `${params.fandom}: ${params.characters.split(',')[0]} - ${new Date().toLocaleDateString()}`
      };
      setHistory(prev => [newHistoryEntry, ...prev]);
    } catch (err) {
      setError('An error occurred while generating the story. Please try again.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const generateNextChapter = async () => {
    if (!chapters.length) return;
    setIsLoading(true);
    setError('');
    stopReading();

    const storySoFar = chapters.join('\n\n---\n\n');

    const prompt = `
      You are a fanfiction-writing AI continuing an existing story.
      Here is the story so far:
      ${storySoFar}

      ---
      
      **CRITICAL INSTRUCTION: Character Voice & Personality Accuracy:** Your highest priority is to perfectly capture the voice, mannerisms, dialect, and personality of each character. Their dialogue must be indistinguishable from the source material. Analyze their canonical vocabulary, sentence structure, humor, and emotional tendencies. Internal monologues and narrative descriptions of their actions must also align perfectly with their established character. This is the most important aspect of the generated story.

      Now, write the next chapter, continuing from where the last one ended. Maintain the same tone, style, and character voices established in the previous chapters. Ensure the chapter moves the plot forward according to the overall storyline provided. Use the original parameters as a guide.

      **Original Parameters**:
      **Fandom**: ${params.fandom}
      **Characters**: ${params.characters}
      **Conflict**: ${params.conflict}
      **Trope**: ${params.trope}
      **Rating**: ${params.rating}
      **Tone**: ${Array.from(params.tones).join(', ')}
      ${params.characterBios ? `**Character Bios**: ${params.characterBios}` : ''}
      ${params.storyline ? `**Overall Storyline**: ${params.storyline}` : ''}
      **Length**: ${params.length}

      Begin writing the next chapter now.
    `;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-pro',
        contents: prompt,
      });
      const nextChapter = response.text;
      const newChaptersArray = [...chapters, nextChapter];
      
      setChapters(newChaptersArray);
      setCurrentChapterIndex(prev => prev + 1);

      // Update history
      setHistory(prevHistory => prevHistory.map(item => 
        item.id === activeStoryId 
          ? { ...item, chapters: newChaptersArray } 
          : item
      ));

    } catch (err) {
      setError('An error occurred while generating the next chapter. Please try again.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };
  
    const reviseChapter = async () => {
        if (!revisionText.trim() || !chapters[currentChapterIndex]) return;
        setIsRevising(true);
        setError('');
        stopReading();

        const storyContext = chapters.slice(0, currentChapterIndex).join('\n\n---\n\n');
        const originalChapter = chapters[currentChapterIndex];

        const prompt = `
            You are a fanfiction-writing AI tasked with revising a chapter based on user feedback.

            **Original Story Context (Previous Chapters):**
            ${storyContext || 'This is the first chapter.'}

            ---

            **Original Chapter Text to be Revised:**
            ${originalChapter}

            ---

            **User's Revision Instructions:**
            "${revisionText}"

            ---

            **Original Story Parameters (for context):**
            **Fandom**: ${params.fandom}
            **Characters**: ${params.characters}
            **Rating**: ${params.rating}
            **Tone**: ${Array.from(params.tones).join(', ')}
            **Overall Storyline**: ${params.storyline}

            **Your Task:**
            Rewrite the entire chapter based on the user's revision instructions. The new chapter should seamlessly replace the old one, maintaining the established characters, plot, and tone, while incorporating the requested changes. The length should be similar to the original chapter.

            Begin writing the revised chapter now.
        `;
        
        try {
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-pro',
                contents: prompt,
            });
            const revisedChapter = response.text;
            
            const newChaptersArray = [...chapters];
            newChaptersArray[currentChapterIndex] = revisedChapter;

            setChapters(newChaptersArray);
            setRevisionText('');

            // Update history
            setHistory(prevHistory => prevHistory.map(item => 
                item.id === activeStoryId 
                ? { ...item, chapters: newChaptersArray } 
                : item
            ));

        } catch (err) {
            setError('An error occurred while revising the chapter. Please try again.');
            console.error(err);
        } finally {
            setIsRevising(false);
        }
    };


  const viewStoryFromHistory = (historyItem) => {
    stopReading();
    setChapters(historyItem.chapters);
    setCurrentChapterIndex(0);
    setActiveStoryId(historyItem.id);
    setIsHistoryOpen(false);
  };

    const decode = (base64) => {
      const binaryString = atob(base64);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      return bytes;
    };

    const decodeAudioData = async (data, ctx) => {
      const dataInt16 = new Int16Array(data.buffer);
      const frameCount = dataInt16.length;
      const buffer = ctx.createBuffer(1, frameCount, 24000);
      const channelData = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        channelData[i] = dataInt16[i] / 32768.0;
      }
      return buffer;
    };
    
    const stopReading = useCallback(() => {
        if (audioSourceRef.current) {
            audioSourceRef.current.stop();
            audioSourceRef.current.disconnect();
            audioSourceRef.current = null;
        }
        setIsPlaying(false);
    }, []);

    const handleReadAloudToggle = useCallback(async () => {
        if (isPlaying) {
            stopReading();
            return;
        }

        const currentStory = chapters[currentChapterIndex];
        if (!currentStory) return;

        setIsGeneratingAudio(true);
        setError('');

        try {
            if (!audioContextRef.current) {
                audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({sampleRate: 24000});
            }
            const audioContext = audioContextRef.current;

            const response = await ai.models.generateContent({
                model: "gemini-2.5-flash-preview-tts",
                contents: [{ parts: [{ text: currentStory }] }],
                config: {
                    responseModalities: [Modality.AUDIO],
                    speechConfig: {
                        voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: selectedVoice },
                        },
                    },
                },
            });
            
            const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

            if (!base64Audio) {
                throw new Error("No audio data received from API.");
            }

            const audioBuffer = await decodeAudioData(decode(base64Audio), audioContext);
            const source = audioContext.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(audioContext.destination);
            
            source.onended = () => {
                setIsPlaying(false);
                audioSourceRef.current = null;
            };

            source.start();
            audioSourceRef.current = source;
            setIsPlaying(true);

        } catch (err) {
            setError('Failed to generate or play audio. Please try again.');
            console.error(err);
        } finally {
            setIsGeneratingAudio(false);
        }
    }, [chapters, currentChapterIndex, selectedVoice, isPlaying, stopReading]);
    
    const handleNext = () => {
        stopReading();
        if (currentChapterIndex < chapters.length - 1) {
            setCurrentChapterIndex(i => i + 1);
        } else {
            generateNextChapter();
        }
    };

    const handlePrev = () => {
        stopReading();
        if (currentChapterIndex > 0) {
            setCurrentChapterIndex(i => i - 1);
        }
    };


  return (
    <>
      <style>{`
        :root {
          --background: #121212;
          --surface: #1e1e1e;
          --primary: #bb86fc;
          --primary-variant: #3700b3;
          --secondary: #03dac6;
          --on-background: #e0e0e0;
          --on-surface: #ffffff;
          --border-color: #333;
          --font-sans: 'Inter', sans-serif;
          --font-serif: 'Lora', serif;
        }
        body {
          margin: 0;
          font-family: var(--font-sans);
          background-color: var(--background);
          color: var(--on-background);
          line-height: 1.6;
        }
        .container {
          max-width: 800px;
          margin: 0 auto;
          padding: 2rem;
        }
        header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          text-align: center;
          margin-bottom: 2rem;
          position: relative;
        }
        .header-content {
           flex-grow: 1;
        }
        header h1 {
          font-family: var(--font-serif);
          font-size: 2.2rem;
          color: var(--on-surface);
          margin-bottom: 0.5rem;
        }
        header p {
          font-size: 1rem;
          color: var(--on-background);
          margin-top: 0;
        }
        .history-btn {
          background: none;
          border: none;
          cursor: pointer;
          padding: 10px;
          display: flex;
          flex-direction: column;
          justify-content: space-around;
          width: 30px;
          height: 25px;
          z-index: 1001;
        }
        .history-btn span {
          width: 100%;
          height: 3px;
          background-color: var(--on-background);
          border-radius: 2px;
          transition: all 0.3s ease;
        }
        .form-card, .story-card {
          background-color: var(--surface);
          border-radius: 12px;
          padding: 2rem;
          margin-bottom: 2rem;
          border: 1px solid var(--border-color);
          box-shadow: 0 4px 20px rgba(0,0,0,0.2);
        }
        .form-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 1.5rem;
        }
        @media (min-width: 768px) {
          .form-grid {
            grid-template-columns: 1fr 1fr;
          }
          .full-width {
            grid-column: 1 / -1;
          }
        }
        .form-group {
          display: flex;
          flex-direction: column;
        }
        label {
          font-weight: 500;
          margin-bottom: 0.5rem;
          color: var(--on-surface);
        }
        input, textarea, select {
          background-color: var(--background);
          color: var(--on-background);
          border: 1px solid var(--border-color);
          border-radius: 8px;
          padding: 0.75rem;
          font-family: var(--font-sans);
          font-size: 0.95rem;
          transition: border-color 0.2s, box-shadow 0.2s;
        }
        input:focus, textarea:focus, select:focus {
          outline: none;
          border-color: var(--primary);
          box-shadow: 0 0 0 3px rgba(187, 134, 252, 0.25);
        }
        textarea {
          resize: vertical;
          min-height: 80px;
        }
        .tone-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
          gap: 0.75rem;
        }
        .tone-option {
          display: flex;
          align-items: center;
          background-color: var(--background);
          padding: 0.6rem 0.8rem;
          border-radius: 6px;
          border: 1px solid var(--border-color);
          transition: background-color 0.2s, border-color 0.2s;
          cursor: pointer;
        }
        .tone-option:has(input:checked) {
            background-color: rgba(187, 134, 252, 0.15);
            border-color: var(--primary);
        }
        .tone-option input[type="checkbox"] {
          margin-right: 0.6rem;
          cursor: pointer;
          accent-color: var(--primary);
        }
        .tone-option label {
          color: var(--on-background);
          margin-bottom: 0;
          cursor: pointer;
          font-weight: 400;
          font-size: 0.9rem;
        }
        .submit-btn {
          grid-column: 1 / -1;
          background-color: var(--primary);
          color: var(--background);
          font-size: 1rem;
          font-weight: 700;
          border: none;
          padding: 0.8rem 1rem;
          border-radius: 8px;
          cursor: pointer;
          transition: background-color 0.2s, transform 0.1s;
        }
        .submit-btn:hover:not(:disabled) {
          background-color: #a966fa;
        }
        .submit-btn:active:not(:disabled) {
          transform: translateY(1px);
        }
        .submit-btn:disabled {
          background-color: #555;
          cursor: not-allowed;
        }
        .chapter-navigation {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 1.5rem;
            padding-bottom: 1.5rem;
            border-bottom: 1px solid var(--border-color);
        }
        .chapter-navigation button {
            background: none;
            border: 1px solid var(--border-color);
            color: var(--on-background);
            padding: 0.5rem 1rem;
            border-radius: 6px;
            cursor: pointer;
            transition: background-color 0.2s, border-color 0.2s;
        }
        .chapter-navigation button:hover:not(:disabled) {
            background-color: var(--surface);
            border-color: var(--primary);
        }
        .chapter-navigation button:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }
        .chapter-navigation span {
            font-weight: 500;
            color: var(--on-surface);
        }
        .story-content {
          font-family: var(--font-serif);
          font-size: 1.05rem;
          white-space: pre-wrap;
          line-height: 1.7;
          color: #f5f5f5;
        }
        .story-content strong { color: #f5f5f5; font-weight: 700; }
        .story-content em { color: #e0e0e0; font-style: italic; }

        .placeholder {
          color: #aaa;
          text-align: center;
          font-style: italic;
        }
        .loading, .error {
          text-align: center;
          font-weight: 500;
          padding: 2rem;
        }
        .error {
          color: #cf6679;
        }
        .history-overlay {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background-color: rgba(0, 0, 0, 0.6);
            z-index: 999;
            opacity: 0;
            visibility: hidden;
            transition: opacity 0.3s ease, visibility 0.3s ease;
        }
        .history-overlay.open {
            opacity: 1;
            visibility: visible;
        }
        .history-panel {
            position: fixed;
            top: 0;
            right: 0;
            width: 320px;
            max-width: 90vw;
            height: 100%;
            background-color: var(--surface);
            box-shadow: -4px 0 15px rgba(0,0,0,0.5);
            z-index: 1000;
            transform: translateX(100%);
            transition: transform 0.3s ease-in-out;
            display: flex;
            flex-direction: column;
        }
        .history-panel.open {
            transform: translateX(0);
        }
        .history-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 1.5rem;
          border-bottom: 1px solid var(--border-color);
        }
        .history-header h2 {
            margin: 0;
            color: var(--on-surface);
        }
        .close-history-btn {
            background: none;
            border: none;
            color: var(--on-background);
            font-size: 1.8rem;
            font-weight: 300;
            cursor: pointer;
            padding: 0.5rem;
            line-height: 1;
        }
        .history-list {
            list-style: none;
            padding: 0 1.5rem 1.5rem 1.5rem;
            margin: 0;
            overflow-y: auto;
            flex-grow: 1;
        }
        .history-item {
            padding: 1rem;
            border-radius: 8px;
            margin-top: 0.5rem;
            cursor: pointer;
            border: 1px solid transparent;
            transition: background-color 0.2s, border-color 0.2s;
        }
        .history-item:hover {
            background-color: var(--background);
            border-color: var(--border-color);
        }
        .history-item p {
            margin: 0;
            font-size: 0.9rem;
            color: var(--on-background);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .no-history {
            text-align: center;
            color: #888;
            margin-top: 2rem;
            padding: 1.5rem;
        }
        .tts-controls {
            margin-top: 2rem;
            padding-top: 1.5rem;
            border-top: 1px solid var(--border-color);
            display: flex;
            gap: 1rem;
            align-items: center;
        }
        .tts-btn {
            background-color: var(--secondary);
            color: var(--background);
            font-weight: 600;
            border: none;
            padding: 0.6rem 1.2rem;
            border-radius: 8px;
            cursor: pointer;
            transition: background-color 0.2s;
            min-width: 150px;
        }
        .tts-btn:hover:not(:disabled) {
            background-color: #00bfa5;
        }
        .tts-btn:disabled {
            background-color: #555;
            cursor: not-allowed;
        }
        .voice-selection-wrapper {
            flex-grow: 1;
            display: flex;
            flex-direction: column;
            gap: 0.25rem;
        }
        .voice-select {
            width: 100%;
        }
        .suggestion-label {
            font-size: 0.8rem;
            color: #aaa;
            font-style: italic;
            padding-left: 0.25rem;
        }
        .revision-panel {
            margin-top: 2rem;
            padding-top: 1.5rem;
            border-top: 1px solid var(--border-color);
        }
        .revision-panel label {
            display: block;
            font-weight: 500;
            margin-bottom: 0.75rem;
            color: var(--on-surface);
        }
        .revision-panel textarea {
            width: 100%;
            box-sizing: border-box;
            min-height: 70px;
            margin-bottom: 1rem;
        }
        .revise-btn {
            background-color: var(--primary-variant);
            color: var(--on-surface);
            font-size: 0.95rem;
            font-weight: 600;
            border: none;
            padding: 0.7rem 1.2rem;
            border-radius: 8px;
            cursor: pointer;
            transition: background-color 0.2s, transform 0.1s;
        }
        .revise-btn:hover:not(:disabled) {
            background-color: #5600d4;
        }
        .revise-btn:disabled {
            background-color: #555;
            cursor: not-allowed;
        }
      `}</style>
      <main className="container">
        <header>
          <div className="header-content">
             <h1>FableForge</h1>
             <p>Craft compelling stories by providing the creative parameters.</p>
          </div>
          <button className="history-btn" onClick={() => setIsHistoryOpen(true)} aria-label="Open story history">
            <span></span>
            <span></span>
            <span></span>
          </button>
        </header>

        <section className="form-card">
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="fandom">Fandom</label>
              <input type="text" id="fandom" value={params.fandom} onChange={e => handleParamChange('fandom', e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="characters">Characters</label>
              <input type="text" id="characters" value={params.characters} onChange={e => handleParamChange('characters', e.target.value)} />
            </div>
            <div className="form-group full-width">
              <label htmlFor="setting">Setting</label>
              <textarea id="setting" value={params.setting} onChange={e => handleParamChange('setting', e.target.value)} />
            </div>
            <div className="form-group full-width">
              <label htmlFor="conflict">Conflict</label>
              <textarea id="conflict" value={params.conflict} onChange={e => handleParamChange('conflict', e.target.value)} />
            </div>
            <div className="form-group full-width">
              <label>Tone (select one or more)</label>
              <div className="tone-grid">
                {TONES.map(tone => (
                  <div key={tone} className="tone-option">
                    <input
                      type="checkbox"
                      id={`tone-${tone}`}
                      value={tone}
                      checked={params.tones.has(tone)}
                      onChange={handleToneCheckboxChange}
                    />
                    <label htmlFor={`tone-${tone}`}>{tone}</label>
                  </div>
                ))}
              </div>
            </div>
            <div className="form-group full-width">
              <label htmlFor="canonAnchors">Canon Anchors (Optional)</label>
              <textarea id="canonAnchors" value={params.canonAnchors} onChange={e => handleParamChange('canonAnchors', e.target.value)} />
            </div>
            <div className="form-group full-width">
              <label htmlFor="characterBios">Character Bios (Optional)</label>
              <textarea id="characterBios" value={params.characterBios} onChange={e => handleParamChange('characterBios', e.target.value)} placeholder="e.g., Make Kurt more assertive than in the show."/>
            </div>
            <div className="form-group full-width">
              <label htmlFor="storyline">Storyline (Optional)</label>
              <textarea id="storyline" value={params.storyline} onChange={e => handleParamChange('storyline', e.target.value)} placeholder="e.g., The story should lead to the characters realizing they have feelings for each other."/>
            </div>
            <div className="form-group">
              <label htmlFor="trope">Trope</label>
              <select id="trope" value={params.trope} onChange={e => handleParamChange('trope', e.target.value)}>
                {TROPES.map(trope => <option key={trope} value={trope}>{trope}</option>)}
              </select>
            </div>
             <div className="form-group">
                <label htmlFor="rating">Rating</label>
                <select id="rating" value={params.rating} onChange={e => handleParamChange('rating', e.target.value)}>
                    {RATINGS.map(rating => <option key={rating} value={rating}>{rating}</option>)}
                </select>
            </div>
            <div className="form-group">
              <label htmlFor="sceneType">Scene Type</label>
              <select id="sceneType" value={params.sceneType} onChange={e => handleParamChange('sceneType', e.target.value)}>
                {SCENE_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="length">Length</label>
              <select id="length" value={params.length} onChange={e => handleParamChange('length', e.target.value)}>
                {LENGTHS.map(length => <option key={length} value={length}>{length}</option>)}
              </select>
            </div>
            <button className="submit-btn" onClick={generateStory} disabled={isLoading}>
              {isLoading && !chapters.length ? 'Writing...' : 'Write Story'}
            </button>
          </div>
        </section>

        {(chapters.length > 0 || isLoading || error) && (
          <section className="story-card">
            {isLoading && !chapters.length && <div className="loading">Generating your story, please wait...</div>}
            {error && !isLoading && <div className="error">{error}</div>}
            {chapters.length > 0 && (
                <>
                    <div className="chapter-navigation">
                        <button onClick={handlePrev} disabled={currentChapterIndex === 0 || isLoading}>
                            &larr; Prev
                        </button>
                        <span>Chapter {currentChapterIndex + 1} / {chapters.length}</span>
                        <button onClick={handleNext} disabled={isLoading}>
                            {isLoading && currentChapterIndex === chapters.length - 1 
                                ? 'Writing...' 
                                : (currentChapterIndex === chapters.length - 1 ? 'Next Chapter →' : 'Next →')}
                        </button>
                    </div>
                    <div className="story-content" dangerouslySetInnerHTML={{ __html: formatTextToHtml(chapters[currentChapterIndex]) }}></div>
                    <div className="tts-controls">
                        <button className="tts-btn" onClick={handleReadAloudToggle} disabled={isGeneratingAudio || !chapters[currentChapterIndex]}>
                            {isGeneratingAudio ? 'Generating Audio...' : (isPlaying ? 'Stop' : 'Read Aloud')}
                        </button>
                        <div className="voice-selection-wrapper">
                            <select 
                                className="voice-select" 
                                value={selectedVoice} 
                                onChange={e => {
                                    const newVoiceId = e.target.value;
                                    const selectedIndex = e.target.selectedIndex;
                                    const currentOptions = characterVoiceOptions.length > 0 ? characterVoiceOptions : VOICES;
                                    const selectedOption = currentOptions[selectedIndex];

                                    setSelectedVoice(newVoiceId);
                                    setSuggestedActor(selectedOption.actor || '');
                                }}
                                disabled={isPlaying || isGeneratingAudio}
                            >
                                {(characterVoiceOptions.length > 0 ? characterVoiceOptions : VOICES).map((option: any) => (
                                  <option key={option.name} value={option.voiceId || option.id}>
                                    {option.name}
                                  </option>
                                ))}
                            </select>
                            {suggestedActor && <small className="suggestion-label">Suggested for {suggestedActor}</small>}
                        </div>
                    </div>
                    <div className="revision-panel">
                        <label htmlFor="revision-input">Want to change something? (Optional)</label>
                        <textarea
                            id="revision-input"
                            value={revisionText}
                            onChange={(e) => setRevisionText(e.target.value)}
                            placeholder="e.g., 'Make this scene more romantic.' or 'Change the dialogue to be more sarcastic.'"
                            disabled={isRevising || isLoading}
                        />
                        <button className="revise-btn" onClick={reviseChapter} disabled={isRevising || isLoading || !revisionText.trim()}>
                            {isRevising ? 'Revising...' : 'Revise Chapter'}
                        </button>
                    </div>
                </>
            )}
          </section>
        )}
      </main>
      <div className={`history-overlay ${isHistoryOpen ? 'open' : ''}`} onClick={() => setIsHistoryOpen(false)}></div>
      <aside className={`history-panel ${isHistoryOpen ? 'open' : ''}`}>
        <div className="history-header">
            <h2>Story History</h2>
            <button className="close-history-btn" onClick={() => setIsHistoryOpen(false)} aria-label="Close history">&times;</button>
        </div>
        {history.length > 0 ? (
          <ul className="history-list">
            {history.map(item => (
              <li key={item.id} className="history-item" onClick={() => viewStoryFromHistory(item)}>
                <p>{item.summary}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="no-history">No stories saved yet.</p>
        )}
      </aside>
    </>
  );
};

const root = ReactDOM.createRoot(document.getElementById('root')!);
root.render(<App />);