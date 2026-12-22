// Made by the reference picture script: where each numbered part sits on studio/static/sections/guide/<type>.png,
// as percentages of the picture (x, y from its top left; w, h). Used to highlight the field being edited.
export const GUIDE_BOXES: Record<string, Record<string, { x: number; y: number; w: number; h: number }>> = {
  "secImage": {
    "kicker": {
      "x": 3.6,
      "y": 6.3,
      "w": 69.8,
      "h": 3.8
    },
    "heading": {
      "x": 3.6,
      "y": 11.2,
      "w": 69.8,
      "h": 7.5
    },
    "headingAccent": {
      "x": 25.3,
      "y": 10.5,
      "w": 32,
      "h": 8.8
    },
    "photo": {
      "x": 3.6,
      "y": 21,
      "w": 92.7,
      "h": 62.8
    },
    "caption": {
      "x": 3.6,
      "y": 87.8,
      "w": 16,
      "h": 4.1
    },
    "button": {
      "x": 76.9,
      "y": 86.1,
      "w": 19.5,
      "h": 7.7
    }
  },
  "secVideoLarge": {
    "kicker": {
      "x": 3.6,
      "y": 5.2,
      "w": 69.8,
      "h": 3.2
    },
    "heading": {
      "x": 3.6,
      "y": 9.4,
      "w": 69.8,
      "h": 6.3
    },
    "headingAccent": {
      "x": 21.9,
      "y": 8.8,
      "w": 27.3,
      "h": 7.4
    },
    "url": {
      "x": 3.6,
      "y": 17.6,
      "w": 92.7,
      "h": 68.8
    },
    "caption": {
      "x": 3.6,
      "y": 89.8,
      "w": 17.5,
      "h": 3.5
    },
    "button": {
      "x": 81.8,
      "y": 88.3,
      "w": 14.5,
      "h": 6.4
    }
  },
  "secPhotoText": {
    "kicker": {
      "x": 3.6,
      "y": 12.5,
      "w": 44.7,
      "h": 5.8
    },
    "heading": {
      "x": 3.6,
      "y": 20.1,
      "w": 44.7,
      "h": 21.3
    },
    "headingAccent": {
      "x": 19.7,
      "y": 28.8,
      "w": 23.3,
      "h": 13.5
    },
    "body": {
      "x": 3.6,
      "y": 44,
      "w": 44.7,
      "h": 29.1
    },
    "button": {
      "x": 3.6,
      "y": 75.7,
      "w": 17.1,
      "h": 11.8
    },
    "photo": {
      "x": 51.6,
      "y": 9.6,
      "w": 44.7,
      "h": 80.8
    }
  },
  "secCta": {
    "kicker": {
      "x": 7.6,
      "y": 29.8,
      "w": 48.7,
      "h": 8.5
    },
    "heading": {
      "x": 7.6,
      "y": 39.6,
      "w": 48.7,
      "h": 17.6
    },
    "headingAccent": {
      "x": 41,
      "y": 37.9,
      "w": 15.3,
      "h": 21
    },
    "body": {
      "x": 7.6,
      "y": 58.6,
      "w": 48.7,
      "h": 11.6
    },
    "button": {
      "x": 64,
      "y": 40.9,
      "w": 14.3,
      "h": 18.3
    },
    "secondButton": {
      "x": 78.6,
      "y": 40.9,
      "w": 13.7,
      "h": 18.3
    },
    "photo": {
      "x": 3.6,
      "y": 14.9,
      "w": 92.7,
      "h": 70.2
    }
  },
  "secCards": {
    "kicker": {
      "x": 3.6,
      "y": 6.5,
      "w": 69.8,
      "h": 3.9
    },
    "heading": {
      "x": 3.6,
      "y": 11.5,
      "w": 69.8,
      "h": 7.8
    },
    "intro": {
      "x": 3.6,
      "y": 20.5,
      "w": 69.8,
      "h": 5
    },
    "cards": {
      "x": 3.6,
      "y": 29,
      "w": 92.7,
      "h": 64.5
    }
  },
  "secFaq": {
    "kicker": {
      "x": 3.6,
      "y": 19.6,
      "w": 32.5,
      "h": 11.8
    },
    "heading": {
      "x": 3.6,
      "y": 35,
      "w": 32.5,
      "h": 23.5
    },
    "items": {
      "x": 39.4,
      "y": 19.6,
      "w": 57,
      "h": 60.9
    }
  },
  "secVideo": {
    "kicker": {
      "x": 3.6,
      "y": 20.7,
      "w": 36.7,
      "h": 6.4
    },
    "heading": {
      "x": 3.6,
      "y": 29,
      "w": 36.7,
      "h": 23.4
    },
    "body": {
      "x": 3.6,
      "y": 55.3,
      "w": 36.7,
      "h": 8.2
    },
    "url": {
      "x": 43.6,
      "y": 10.5,
      "w": 52.8,
      "h": 79
    },
    "button": {
      "x": 3.6,
      "y": 66.4,
      "w": 14.8,
      "h": 12.9
    }
  },
  "secGallery": {
    "kicker": {
      "x": 3.6,
      "y": 6,
      "w": 69.8,
      "h": 3.6
    },
    "heading": {
      "x": 3.6,
      "y": 10.6,
      "w": 69.8,
      "h": 7.2
    },
    "photos": {
      "x": 3.6,
      "y": 20.5,
      "w": 92.7,
      "h": 73.6
    }
  },
  "secStats": {
    "kicker": {
      "x": 3.6,
      "y": 12.4,
      "w": 69.8,
      "h": 7.5
    },
    "heading": {
      "x": 3.6,
      "y": 22.1,
      "w": 69.8,
      "h": 14.9
    },
    "stats": {
      "x": 3.6,
      "y": 42.6,
      "w": 92.7,
      "h": 45
    }
  },
  "secQuote": {
    "quote": {
      "x": 9.6,
      "y": 33.7,
      "w": 80.7,
      "h": 28.5
    },
    "name": {
      "x": 48.2,
      "y": 68.2,
      "w": 10,
      "h": 6.8
    },
    "role": {
      "x": 48.2,
      "y": 73.9,
      "w": 10,
      "h": 6.1
    },
    "photo": {
      "x": 41.8,
      "y": 67.1,
      "w": 5.8,
      "h": 13.8
    }
  },
  "secLogos": {
    "kicker": {
      "x": 3.6,
      "y": 14.7,
      "w": 69.8,
      "h": 8.9
    },
    "heading": {
      "x": 3.6,
      "y": 26.2,
      "w": 69.8,
      "h": 17.7
    },
    "logos": {
      "x": 3.6,
      "y": 50.6,
      "w": 92.7,
      "h": 34.7
    }
  }
};
