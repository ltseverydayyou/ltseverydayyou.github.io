"use strict";
window.RadioConfig={
  "key": "chalga",
  "title": "Чалга радио",
  "defaultStation": "veronika",
  "stations": {
    "veselina": {
      "name": "Радио Веселина",
      "site": "https://www.radioveselina.bg/",
      "urls": [
        "https://nova-radio.neterra.tv/veselina"
      ]
    },
    "veronika": {
      "name": "Радио Вероника",
      "site": "https://www.radioveronika.bg/",
      "urls": [
        "https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO_VERONIKAAAC_H.aac?dist=WEBSITEBG",
        "https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO_VERONIKAAAC_L.aac?dist=WEBSITEBG"
      ]
    },
    "ultra": {
      "name": "Радио Ултра • Перник",
      "site": "https://play.radioultra.bg/",
      "urls": [
        "https://play.radioultra.bg/?stream=1&ch=pernik",
        "https://play.radioultra.bg/?stream=1&ch=ultra-low"
      ],
      "cacheBust": true
    },
    "payner": {
      "name": "Радио Пайнер",
      "site": "https://www.payner.bg/medii/",
      "urls": [],
      "embed": {
        "url": "https://i.cdn.bg/live/S8LTlYjQhF",
        "height": 195,
        "provider": "Radio Payner / Evolink"
      }
    },
    "veselinaretro": {
      "name": "Веселина Ретро",
      "site": "https://play.nova.bg/video/veselinaretro/611098",
      "urls": [
        "https://nova-radio.neterra.tv/veselinaretro"
      ]
    },
    "folkmix": {
      "name": "Радио Folk Mix",
      "site": "https://radiofolkmix.com/",
      "urls": [
        "https://listen.radiofolkmix.com:443/folkmixios"
      ]
    },
    "jega": {
      "name": "Радио Жега",
      "site": "https://www.radiojega.com/",
      "urls": [
        "https://g5.turbohost.eu/proxy/radiojega/stream"
      ],
      "embed": {
        "url": "https://radioko.com/embed/player/?s=bg/%D1%80%D0%B0%D0%B4%D0%B8%D0%BE-%D0%B6%D0%B5%D0%B3%D0%B0-96&t=dark",
        "height": 80,
        "provider": "radioko"
      }
    },
    "lelemale": {
      "name": "Радио Леле Мале",
      "site": "https://radiolelemale.bg/",
      "urls": [
        "https://play-radio0.jump.bg:7332/stream64"
      ]
    },
    "chalgahit": {
      "name": "Радио Чалга Хит",
      "site": "https://onlineradiobox.com/bg/chalgahit/",
      "urls": [],
      "embed": {
        "url": "chalgahit-player.html",
        "height": 130,
        "provider": "Online Radio Box",
        "local": true
      }
    },
    "folkbg": {
      "name": "Радио Фолк БГ",
      "site": "https://folkbg.net/",
      "urls": [
        "https://listen.folkbg.net:8443/folkbg",
        "https://folkbg.ombadmin.com/folkbg"
      ],
      "embed": {
        "url": "https://radioko.com/embed/player/?s=bg/folkbg-player-2&t=dark",
        "height": 80,
        "provider": "radioko"
      }
    },
    "megahit": {
      "name": "Радио Мега Хит",
      "site": "https://radio-megahit.com/",
      "urls": [
        "https://cast5.asurahosting.com/proxy/radio_megahit/stream"
      ]
    },
    "orgazam": {
      "name": "Радио Оргазъм Фолк",
      "site": "https://orgazamfolk.club/",
      "urls": [
        "https://azura.orgazamfolk.club/listen/play/fm"
      ]
    },
    "nazdrave": {
      "name": "Фолк Радио Наздраве",
      "site": "https://folkradionazdrave.com/",
      "urls": [
        "https://nazdrave.123castbg.eu/stream"
      ]
    },
    "chakaraka": {
      "name": "Радио Чака Рака",
      "site": "https://online-radio-bg.com/radio-caka-raka",
      "urls": [
        "https://play-radio0.jump.bg:7146/;"
      ]
    },
    "partymix": {
      "name": "Радио Парти Микс",
      "site": "https://pozdravite.net/",
      "urls": [
        "https://cast6.asurahosting.com/proxy/iliyan12/stream.mp3"
      ]
    },
    "adrenalina": {
      "name": "Радио Адреналина",
      "site": "https://radioadrenalina.free.bg/",
      "urls": [
        "https://ssl22.radyotelekom.com/8386/stream"
      ],
      "embed": {
        "url": "https://ssl22.radyotelekom.com/cp/widgets/player/single/?p=8386",
        "height": 110,
        "provider": "Radio Adrenalina"
      }
    },
    "nazdravegold": {
      "name": "Наздраве Gold",
      "site": "https://folkradionazdrave.com/",
      "urls": [
        "https://gold.123castbg.eu/stream"
      ]
    },
    "ultrablagoevgrad": {
      "name": "Ултра • Благоевград",
      "site": "https://play.radioultra.bg/",
      "urls": [
        "https://play.radioultra.bg/?stream=1&ch=blagoevgrad",
        "https://play.radioultra.bg/?stream=1&ch=ultra-low"
      ],
      "cacheBust": true
    },
    "ultrasandanski": {
      "name": "Ултра • Сандански",
      "site": "https://play.radioultra.bg/",
      "urls": [
        "https://play.radioultra.bg/?stream=1&ch=sandanski",
        "https://play.radioultra.bg/?stream=1&ch=ultra-low"
      ],
      "cacheBust": true
    },
    "ultrapazardzhik": {
      "name": "Ултра • Пазарджик",
      "site": "https://play.radioultra.bg/",
      "urls": [
        "https://play.radioultra.bg/?stream=1&ch=pazardzhik",
        "https://play.radioultra.bg/?stream=1&ch=ultra-low"
      ],
      "cacheBust": true
    }
  }
};
