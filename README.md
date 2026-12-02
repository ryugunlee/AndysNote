# AndysNote
구글 드라이브에서 일기장을 만드는 프로그램
https://ryugunlee.github.io/AndysNote/
에서 사용할 수도 있다. 테스트중

## 개인정보처리방침

https://ryugunlee.github.io/AndysNote/privacy.html 참고
(Google OAuth 동의 화면에는 앱 홈페이지와 같은 도메인이어야 해서 이 링크를 씀)

## Claude 패널 (PC 전용)

1. VSCode의 Claude Code 확장에 로그인한다.
2. `python tools/claude-bridge/bridge.py --notes "노트 폴더"` 를 켜 둔다.
3. 앱의 설정 > AI 어시스턴트에서 켜고, 2번 화면에 나온 비밀 코드를 넣는다.
4. 위쪽 Claude 버튼을 누른다. 브라우저가 로컬 네트워크 접근을 물으면 허용한다.

### 다시 켤 때 (PC를 재시작했거나 터미널을 닫았을 때)

PowerShell 터미널에 아래를 붙여 넣는다. 폴더 주소 두 개는 자기 것으로 바꾼다.
비밀 코드는 그대로이므로 다시 넣지 않아도 된다. 끄려면 Ctrl+C를 누른다.

```powershell
cd "AndysNote 폴더 주소"
python tools/claude-bridge/bridge.py --notes "노트 폴더 주소"
```

Claude는 노트 폴더를 읽기만 한다. 글은 "적용"이나 "새 노트로 저장"을 눌러야 바뀐다.
