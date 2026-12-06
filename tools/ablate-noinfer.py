# Абляция мест `NoInfer` в reference.ts (журнал 1.65): снять обёртку на одном месте, прогнать `reference.mjs cur` и регресс, восстановить. Нужна копия /tmp/claude-0/reference.pre-ablate (исходный reference.ts).
import subprocess,sys,shutil
base='/home/claude/holyscript/'
orig=open('/tmp/claude-0/reference.pre-ablate').read()
sites={
 'slotChecks':("[noInfer(inter(slotChecks.map(slotText)) as Pos)]","[inter(slotChecks.map(slotText)) as Pos]"),
 'mixed':("mixed.forEach((value) => parts.push(noInfer(label(mixedKey(value)))))","mixed.forEach((value) => parts.push(label(mixedKey(value))))"),
 'members':("inferKeysOf(value).map((key) => noInfer(label(key)))","inferKeysOf(value).map((key) => label(key))"),
 'result':("parts.push(lambdaInside || bareSink(sink) ? text : noInfer(text))","parts.push(text)"),
 'openDerived':("? noInfer(label(key)) : label(key)))","? label(key) : label(key)))"),
}
for name,(a,b) in [(k,v) for k,v in sites.items() if k in ('members','result','openDerived')]:
    assert orig.count(a)==1,(name,orig.count(a))
    open(base+'src/reference/reference.ts','w').write(orig.replace(a,b))
    subprocess.run('node tools/dev.mjs snapshot tmp',shell=True,cwd=base,capture_output=True)
    cur=subprocess.run('node tools/reference.mjs cur | tail -1',shell=True,cwd=base,capture_output=True,text=True).stdout.strip()
    reg=subprocess.run('timeout 250 node tools/regress.mjs | grep -v "^ok"',shell=True,cwd=base,capture_output=True,text=True).stdout.strip()
    print('==',name,'|',cur,'\n',reg[:600],flush=True)
open(base+'src/reference/reference.ts','w').write(orig)
