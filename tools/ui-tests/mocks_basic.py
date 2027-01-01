"""What the browser tests share. A pretended Android side, and a network that answers nothing: a test lets through what it needs.
The tests run the part above `main` as their own beginning."""
HERE = __import__('os').path.dirname(__import__('os').path.abspath(__file__))
import asyncio, re
from playwright.async_api import async_playwright
# Capacitor as the page finds it on a phone. __said collects what the page asked of the other apps.
MOCK = """
window.__said = [];
window.Capacitor = { isNativePlatform: () => true, Plugins: {
  Geolocation: { requestPermissions: async () => ({location:'granted'}), getCurrentPosition: async () => ({coords:{latitude:39.3643, longitude:-76.7034, altitude:150, accuracy:12}}) },
  Sensors: { list: async () => ({sensors:[{type:6, name:'ICP20100 Pressure', vendor:'test', resolution:1, max:1}]}), env: async () => ({time:Date.now(), pressure:1004.8, light:12.5}) },
  Barometer: { isAvailable: async () => ({available:true}), read: async () => ({hPa:1004.8, time:Date.now()}) },
  Share: { share: async o => { window.__said.push(['share', o]); } },
  Apps: { launchPage: async () => ({page: window.__page || ''}), writeFile: async o => { window.__said.push(['file', o]); return {uri:'file:///cache/shared/' + o.name}; }, crash: async () => ({last:''}) } } };
"""
async def route(r):
    if r.request.url.startswith('file:'): return await r.continue_()
    return await r.abort()
async def main():
    pass
