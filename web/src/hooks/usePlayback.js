import { createContext, useContext } from 'react';

/**
 * What any track list or card needs to show and control playback:
 * { catalog, currentId, playing, liked, isGuest, select, like, queueNext, openPlaylist }.
 */
export const PlaybackContext = createContext(null);

export const usePlayback = () => useContext(PlaybackContext);
