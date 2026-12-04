#!/usr/bin/env python3
"""Generate the narrated guide with the free VOICEVOX engine on localhost.
Requires running VOICEVOX, ffmpeg, and Python 3. No user reading records are used.
"""
import argparse
import base64
import io
import json
import pathlib
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
import wave

ROOT = pathlib.Path(__file__).resolve().parents[1]
CUES = [
    (0, 6, "まずは、本をきろくする、を押そう。"),
    (6, 12, "本の裏にある、上のバーコードを読み取ろう。"),
    (12, 18, "本の名前とページ数を確認して、きろくしよう。"),
    (18, 24, "家族を追加すれば、みんなで読書を楽しめるよ。"),
    (24, 30, "つみあげで、読んだ本の高さを見てみよう。"),
    (30, 35, "学校では、学校モードに切り替えよう。"),
]
RATE = 24000

def request(base, path, query=None, body=None):
    url = base + path + ("?" + urllib.parse.urlencode(query) if query else "")
    req = urllib.request.Request(url, data=(json.dumps(body, ensure_ascii=False).encode() if body is not None else None), headers={"Content-Type":"application/json"}, method="GET" if path=="/speakers" else "POST")
    with urllib.request.urlopen(req, timeout=120) as res:
        return res.read()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--engine", default="http://127.0.0.1:50021")
    parser.add_argument("--speaker", default="東北ずん子")
    parser.add_argument("--style", default="ノーマル")
    args = parser.parse_args()
    base=args.engine.rstrip("/")
    speakers = json.loads(request(base, "/speakers"))
    speaker = next((s for s in speakers if s["name"] == args.speaker), None)
    if not speaker: raise SystemExit("指定された音声がエンジンにありません。最新のVOICEVOXを起動してください。")
    style = next((s for s in speaker["styles"] if s["name"] == args.style and s.get("type","talk")=="talk"), None)
    if not style: raise SystemExit("指定されたトークスタイルが見つかりません。")
    voice_id = style["id"]
    assets=ROOT/"assets"
    with tempfile.TemporaryDirectory() as tmp:
        tmp=pathlib.Path(tmp)
        original=tmp/"original.mp4"
        original.write_bytes(base64.b64decode((assets/"guide.mp4.b64").read_text().strip(),validate=True))
        audio=bytearray(35*RATE*2)
        for start,end,text in CUES:
            query=json.loads(request(base,"/audio_query",{"speaker":voice_id,"text":text},{}))
            query.update(speedScale=0.95, volumeScale=0.95, prePhonemeLength=0.04, postPhonemeLength=0.08, outputSamplingRate=RATE, outputStereo=False)
            available=int((end-start-0.30)*RATE)
            for attempt in range(4):
                raw=request(base,"/synthesis",{"speaker":voice_id},query)
                with wave.open(io.BytesIO(raw),"rb") as w:
                    if (w.getframerate(),w.getnchannels(),w.getsampwidth()) != (RATE,1,2):
                        raise ValueError("予期しないWAV形式")
                    frames=w.readframes(w.getnframes())
                length=len(frames)//2
                if length<=available: break
                query["speedScale"]*=length/available*1.02
            else:
                raise RuntimeError("ナレーションが場面の時間に収まりません: "+text)
            pos=int((start+0.13)*RATE)*2
            audio[pos:pos+len(frames)]=frames
        wav=tmp/"narration.wav"
        with wave.open(str(wav),"wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(audio)
        output=tmp/"guide-voice.mp4"
        subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-i",str(original),"-i",str(wav),"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","96k","-movflags","+faststart","-metadata","comment=VOICEVOX:"+args.speaker,"-t","35",str(output)],check=True)
        (assets/"guide-voice.mp4.b64").write_text(base64.b64encode(output.read_bytes()).decode("ascii"),encoding="ascii")
        (assets/"guide-voice-credit.txt").write_text("VOICEVOX:"+args.speaker+"\n",encoding="utf-8")
        print("音声付きMP4を生成しました。", output.stat().st_size, "bytes")
if __name__=="__main__": main()
