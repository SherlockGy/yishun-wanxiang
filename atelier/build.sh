#!/bin/zsh
set -eu
# 在项目根目录执行，使用系统自带的图形与编码框架。
mkdir -p work
clang++ -O3 -std=c++17 -fobjc-arc -Wno-deprecated-declarations -framework CoreGraphics -framework CoreText -framework CoreMedia -framework CoreVideo -framework Metal -framework AVFoundation -framework Foundation -framework ImageIO atelier/film.mm -o work/film
