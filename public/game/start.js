const SIX_HOURS = 6 * 60 * 60 * 1000;
const CITIES = {
  delhi: [77.2295, 28.6129],
  mumbai: [72.8235, 18.9432],
  bengaluru: BENGALURU,
  hyderabad: [78.4738, 17.4239],
  chennai: [80.2824, 13.0499],
  kolkata: [88.3426, 22.5553],
  pune: [73.8416, 18.5196],
  jaipur: [75.8069, 26.9124],
  ahmedabad: [72.5797, 23.03],
};

function openingView() {
  const unfinished = store.get('active');
  if (me && unfinished?.pts.length && Date.now() - unfinished.pts.at(-1)[2] < SIX_HOURS) {
    begin(unfinished);
    return toast('Picked up your run where it left off.');
  }

  // The home page links here as /play#mumbai or /play#here.
  const place = location.hash.slice(1);
  history.replaceState(null, '', location.pathname);
  if (place === 'here') return locate();
  if (CITIES[place]) return map.jumpTo({ center: CITIES[place], zoom: 12.5 });
  locateIfAllowed();
}

async function locateIfAllowed() {
  const permission = await navigator.permissions?.query({ name: 'geolocation' });
  if (permission?.state === 'granted') locate(true);
}

refreshMe();
upload();
loadLand();
openingView();

if (location.protocol === 'https:') navigator.serviceWorker?.register('/sw.js');
