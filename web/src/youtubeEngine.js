// Loads YouTube's official IFrame Player API. Videos always play in YouTube's own visible player.
// https://developers.google.com/youtube/iframe_api_reference

export const YT_STATE = { unstarted: -1, ended: 0, playing: 1, paused: 2, buffering: 3, cued: 5 };

let apiPromise = null;

export function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      script.remove();
      reject(new Error('The YouTube player could not load.'));
    };
    document.head.append(script);
  });
  return apiPromise;
}

export function youtubeErrorMessage(code) {
  if (code === 101 || code === 150) return 'This video’s owner does not allow it to play outside YouTube.';
  if (code === 100) return 'This video is private or was removed.';
  if (code === 2) return 'This YouTube link is not valid.';
  return 'This YouTube video could not play.';
}
