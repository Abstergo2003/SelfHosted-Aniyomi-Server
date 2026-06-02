===========================================================================
                    MIHON & ANIYOMI LOCAL MEDIA SERVER
===========================================================================

This directory is dynamically scanned and served to your Mihon (Comic)
and Aniyomi (Video) extensions. Organize your local files inside the folders
below to automatically index and read/stream them.

---------------------------------------------------------------------------
1. ORGANIZING COMICS / MANGA (media/comics/)
---------------------------------------------------------------------------
Each subfolder inside "comics/" represents a single Manga or Comic.
Inside that manga folder, create subfolders for each Chapter. Place your 
comic page image files (.jpg, .jpeg, .png, .webp, .gif) inside the chapter 
folders.

Directory structure example:
media/
└── comics/
    └── My Hero Manga/                   <-- Scanned as Manga
	|---- artist.txt
	|---- tags.txt
	|---- author.txt
	|---- description.txt
        ├── cover.jpg                    <-- Scanned as Cover Art (optional)
        ├── Chapter 01/                  <-- Scanned as Chapter 1
        │   ├── 01.jpg                   <-- Comic Pages (scanned naturally)
        │   ├── 02.png
        │   └── 03.webp
        └── Chapter 02/                  <-- Scanned as Chapter 2
            ├── 01.jpg
            ├── 02.jpg
            └── 03.jpg

* File/Folder Sorting: Image files and chapter folders are sorted using natural 
  alphanumeric order (so "Chapter 2" stays before "Chapter 10").

---------------------------------------------------------------------------
2. ORGANIZING VIDEOS / ANIME (media/videos/)
---------------------------------------------------------------------------
Each subfolder inside "videos/" represents a single Video Show or Anime Series.
Inside that folder, place your video files (.mp4, .mkv, .avi, .webm, .m4v).
Each video file is scanned and served as an Episode.

Directory structure example:
media/
└── videos/
    └── My Cool Show/                    <-- Scanned as Video Show/Anime
        ├── cover.png                    <-- Scanned as Cover Art (optional)
        ├── Episode 01.mp4               <-- Scanned as Episode 1
        ├── Episode 02.mkv               <-- Scanned as Episode 2
        └── Special Episode.webm         <-- Scanned as Episode (epNumber: -1)

* Video Streaming: The server automatically supports HTTP Range Requests.
  This allows you to play, pause, seek, and rewind large video files (like 1080p MKVs) 
  inside Aniyomi smoothly and with zero buffering issues!
===========================================================================
