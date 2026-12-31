// This is a geographic journey, not the launch order of the different Climate Weeks.
export const cities = [
  {
    name: 'New York City', key: 'New York', place: 'United States · 2009',
    story: 'Climate Group launched Climate Week NYC alongside the UN General Assembly. Here, researchers meet policymakers and investors to shape climate policy and funding.',
    source: 'https://www.climateweeknyc.org/', link: 'Climate Week NYC',
    view: [-62, 34, 0.425], seconds: 10,
  },
  {
    name: 'San Francisco', key: 'San Francisco', place: 'United States · 2023',
    story: 'At SF Climate Week, entrepreneurs show new climate technology to potential customers and impact investors. A prototype can find its first buyer here.',
    source: 'https://sfclimateweek.org/', link: 'SF Climate Week',
    view: [-110, 32, 0.46], seconds: 10,
  },
  {
    name: 'London', key: 'London', place: 'United Kingdom',
    story: 'The movement spans the Atlantic. Since 2019, London Climate Action Week has brought diplomats, businesses and neighbourhood groups together to work on climate action.',
    source: 'https://londonclimateactionweek.org/', link: 'London Climate Action Week',
    view: [-13, 47, 0.44], seconds: 9,
  },
  {
    name: 'Munich', key: 'Munich', place: 'Germany',
    story: 'In Munich, residents, scientists and local companies share a concrete goal: making their city climate neutral by 2035.',
    source: 'https://www.munichclimateweek.com/', link: 'Munich Climate Week',
    view: [14, 42, 0.72], seconds: 7,
  },
  {
    name: 'Paris', key: 'Paris', place: 'France',
    story: 'Paris Climate & Nature Week brings two questions together. How can we cut emissions and protect the ecosystems we depend on?',
    source: 'https://parisclimateandnatureweek.com/en', link: 'Paris Climate & Nature Week',
    view: [9, 44, 0.61], seconds: 8,
  },
  {
    name: 'Dhaka', key: 'Dhaka', place: 'Bangladesh · 17–21 January 2027',
    story: 'Mycellium and the Climate Week Network bring Bangladesh its first citywide Climate Week. Grassroots leaders will tell their stories live to investors from the Global South and Global North.',
    source: 'https://climateweeknetwork.org/dhaka', link: 'Dhaka in the network',
    view: [80, 26, 0.46], seconds: 12,
  },
]

export const venues = {
  meridien: { name: 'Le Méridien Dhaka', area: 'Airport Road', height: 1.32 },
  buet: { name: 'BUET', area: 'Palashi', height: 0.78 },
  wilson: { name: 'Sir John Wilson School', area: 'United City', height: 0.64 },
  gulshan: { name: 'Crowne Plaza Dhaka Gulshan', area: 'Gulshan 2', height: 1.8 },
  airport: { name: 'Crowne Plaza Dhaka Airport', area: 'Kurmitola', height: 1.07 },
}

export const visits = [
  { day: 1, key: 'meridien', angle: -29, seconds: 7 },
  { day: 2, key: 'buet', angle: 25, seconds: 7 },
  { day: 2, key: 'wilson', angle: -28, seconds: 7 },
  { day: 3, key: 'gulshan', angle: 29, seconds: 7 },
  { day: 3, key: 'airport', angle: -34, seconds: 6, event: 'Investment dinner' },
  { day: 4, key: 'airport', angle: -61, seconds: 6 },
  { day: 5, key: 'gulshan', angle: -29, seconds: 8 },
]

export const stops = [...cities, ...visits]
