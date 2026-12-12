"""Build one row per participant-day from the ETH Zurich MS dataset (Zenodo 10497826) + Open-Meteo weather.

Only uses signals a consumer smartwatch also gives (sleep duration, steps, heart rate, HRV), so the weights
transfer to the app. Output: data/processed/eth_daily.csv (git-ignored: derived from real health data).

Usage:  python model/build_eth_daily.py
Needs:  data/raw/eth/Dataset/<user>/{fatigueVAS,hrv_segments,everion_walks}.csv, Patient_health_info.xlsx
        data/external/openmeteo_zurich_2019_2021.json  (see docs/07-risk-model.md for the exact URL)
"""
from __future__ import annotations

import glob
import json
import os
import warnings

import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw", "eth", "Dataset")
WEATHER = os.path.join(ROOT, "data", "external", "openmeteo_zurich_2019_2021.json")
OUT = os.path.join(ROOT, "data", "processed", "eth_daily.csv")
TZ = "Europe/Zurich"
MIN_HRV_SEGMENTS_FOR_WEAR = 12  # < 1 h of good 5-min HRV segments in a day -> treat the watch as "not worn"


def _load(name: str) -> pd.DataFrame:
    parts = []
    for f in glob.glob(os.path.join(RAW, "*", f"{name}.csv")):
        df = pd.read_csv(f)
        df["user"] = os.path.basename(os.path.dirname(f))
        parts.append(df)
    return pd.concat(parts, ignore_index=True)


def _local(ts: pd.Series, unit: str) -> pd.Series:
    return pd.to_datetime(ts, unit=unit, utc=True).dt.tz_convert(TZ)


def fatigue_daily() -> pd.DataFrame:
    fv = _load("fatigueVAS")
    fv["t"] = _local(fv["timestamp"], "s")
    fv["date"] = fv["t"].dt.normalize().dt.tz_localize(None)
    return (fv.groupby(["user", "date"])["value"]
              .agg(fatigue_mean="mean", fatigue_max="max", fatigue_n="size").reset_index())


def hrv_daily() -> pd.DataFrame:
    """Sleep duration, nocturnal HRV/HR (recovery) and daytime HRV/HR (stress proxy) per day."""
    h = _load("hrv_segments")
    h["t"] = _local(h["start_time"], "ms")
    h["date"] = h["t"].dt.normalize().dt.tz_localize(None)
    # A night belongs to the morning it ends on: shift sleep segments by +12 h before taking the date.
    h["night_of"] = (h["t"] + pd.Timedelta(hours=12)).dt.normalize().dt.tz_localize(None)

    # hours_slept on a segment = length of the night that ended at that segment's `wake_up` timestamp.
    h["wake_date"] = _local(h["wake_up"], "s").dt.normalize().dt.tz_localize(None)
    sleep = (h.dropna(subset=["hours_slept"]).groupby(["user", "wake_date"])["hours_slept"].median()
               .rename("sleep_h").reset_index().rename(columns={"wake_date": "date"}))
    sleep = sleep[(sleep.sleep_h >= 2) & (sleep.sleep_h <= 14)]  # drop implausible detections

    night = (h[h.status == "sleep"].groupby(["user", "night_of"])
               .agg(night_rmssd=("rmssd", "median"), night_hr=("mean_hr", "median"), night_n=("rmssd", "size"))
               .reset_index().rename(columns={"night_of": "date"}))
    night = night[night.night_n >= 6].drop(columns="night_n")  # >= 30 min of clean sleep segments

    day = (h[h.status == "wake"].groupby(["user", "date"])
             .agg(day_rmssd=("rmssd", "median"), day_hr=("mean_hr", "median"), day_n=("rmssd", "size"))
             .reset_index())
    wear = h.groupby(["user", "date"]).size().rename("hrv_segments").reset_index()
    day = day[day.day_n >= 6].drop(columns="day_n")

    out = wear.merge(sleep, on=["user", "date"], how="outer")
    out = out.merge(night, on=["user", "date"], how="outer").merge(day, on=["user", "date"], how="outer")
    return out


def steps_daily() -> pd.DataFrame:
    w = _load("everion_walks")
    w["date"] = _local(w["timestamp"], "s").dt.normalize().dt.tz_localize(None)
    return (w.groupby(["user", "date"]).agg(steps=("steps", "sum"), walk_min=("steps", lambda s: s.size / 60))
              .reset_index())


def weather_daily() -> pd.DataFrame:
    d = json.load(open(WEATHER))["daily"]
    wx = pd.DataFrame(d).rename(columns={
        "time": "date", "temperature_2m_max": "tmax", "temperature_2m_min": "tmin", "temperature_2m_mean": "tmean",
        "apparent_temperature_max": "app_tmax", "relative_humidity_2m_mean": "humidity",
        "pressure_msl_mean": "pressure", "daylight_duration": "daylight_s"})
    wx["date"] = pd.to_datetime(wx["date"])
    wx["daylight_h"] = wx.pop("daylight_s") / 3600
    wx = wx.sort_values("date").reset_index(drop=True)
    wx["tmean_7d"] = wx["tmean"].rolling(7, min_periods=4).mean().shift(1)  # mean of the 7 days before
    return wx


def build() -> pd.DataFrame:
    demo = pd.read_excel(os.path.join(RAW, "Patient_health_info.xlsx"), sheet_name="Demographics")
    demo = demo.rename(columns={"userID": "user"})[["user", "group", "MS_type", "EDSS", "age", "gender"]]

    fat = fatigue_daily()
    # one continuous calendar per user (between first and last fatigue rating) so "yesterday" is really yesterday
    cal = (fat.groupby("user")["date"].agg(["min", "max"]).apply(
        lambda r: pd.date_range(r["min"], r["max"], freq="D"), axis=1).explode().rename("date").reset_index())
    cal["date"] = pd.to_datetime(cal["date"])
    df = cal.merge(fat, on=["user", "date"], how="left")
    df = df.merge(hrv_daily(), on=["user", "date"], how="left").merge(steps_daily(), on=["user", "date"], how="left")
    worn = df["hrv_segments"].fillna(0) >= MIN_HRV_SEGMENTS_FOR_WEAR
    df.loc[~worn, ["steps", "walk_min", "day_rmssd", "day_hr"]] = np.nan
    df.loc[worn & df["steps"].isna(), ["steps", "walk_min"]] = 0.0  # worn but no walk detected
    df = df.merge(weather_daily(), on="date", how="left").merge(demo, on="user", how="left")
    return df.sort_values(["user", "date"]).reset_index(drop=True)


if __name__ == "__main__":
    warnings.filterwarnings("ignore", category=UserWarning)  # openpyxl data-validation warning
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    daily = build()
    daily.to_csv(OUT, index=False)
    print(f"wrote {OUT}: {len(daily)} user-days, {daily.user.nunique()} users")
    print(daily.notna().mean().round(2).to_string())
