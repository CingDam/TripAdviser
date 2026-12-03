// ── 인터페이스 ─────────────────────────────────────────────────────────────

export interface CityDetail {
  cityNum: number;
  cityName: string;
  country: string;
  lat: number;
  lng: number;
  imageUrl: string | null;
  planCount: number;
}

export interface WeatherDay {
  date: string;
  max: number;
  min: number;
  weatherCode: number;
}

export interface CurrentWeather {
  temperature: number;
  windspeed: number;
  weatherCode: number;
  isDay: boolean;
}

export interface WeatherData {
  current: CurrentWeather;
  daily: WeatherDay[];
}

export interface Attraction {
  name: string;
  rating: number | undefined;
  photo: string | undefined;
  vicinity: string;
}

export interface CommunityPost {
  communityNum: number;
  title: string;
  content: string;
  viewCount: number;
  createdAt: string;
  user: { userNum: number; name: string };
}

export interface PostRow extends CommunityPost {
  likeCount: number;
}

export interface OpenMeteoResponse {
  current_weather: {
    temperature: number;
    windspeed: number;
    weathercode: number;
    is_day: number; // 1=낮, 0=밤
  };
  daily: {
    time: string[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    weathercode: number[];
  };
}
