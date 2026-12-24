// Browsers slow down timers in tabs you aren't looking at, but not in workers.
// Without this, a scan would crawl while you work in another tab.
onmessage = ({ data: { id, ms } }) => setTimeout(() => postMessage(id), ms);
