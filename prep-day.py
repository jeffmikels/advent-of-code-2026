#!/usr/bin/env python3

import sys
import shutil
import re
import os
import requests
import tomllib

daynum = sys.argv[1]

Session = ''
with open('env.toml', 'rb') as f:
  config = tomllib.load(f)['config']
  print(dir(config))
  Session = config['session']


def download_day(x):
  url = f"https://adventofcode.com/2026/day/{x}/input"
  headers = {"Cookie": f"session={Session}"}
  r = requests.get(url, headers=headers)
  with open(f"d{x}-input.txt", "w") as f:
    f.write(r.text)


def copy_day(x):
  prev = int(x) - 1
  dst = f"day{x}.ts"
  shutil.copy("dayX.ts", dst)
  with open(dst, 'r') as f:
    data = f.read()
  data = data.replace('DayX', f'Day{x}').replace('dx', f'd{x}')
  with open(dst, 'w') as f:
    f.write(data)

  with open('main.ts', 'r') as f:
    data = f.read()
    data = re.sub(r'day := \d+', f'day := {daynum}', data)
  out = []
  for line in data.split('\n'):
    out.append(line)
    if f'Day{prev}(' in line:
      out.append(f' case {x}:\n   answers = Day{x}(input)')
  with open('main.ts', 'w') as f:
    f.write('\n'.join(out))


download_day(daynum)
copy_day(daynum)
os.system(f'code day{daynum}.ts')
