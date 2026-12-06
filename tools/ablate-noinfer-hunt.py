# Абляция мест `NoInfer` на охоте (журнал 1.66): как ablate-noinfer.py, но проверка — hunt по случайным программам.
import subprocess,sys,shutil
base='/home/claude/holyscript/'
orig=open('/tmp/claude-0/reference.pre-ablate').read()
sites={
 'slotChecks':("[noInfer(inter(slotChecks.map(slotText)) as Pos)]","[inter(slotChecks.map(slotText)) as Pos]"),
 'mixed':("mixed.forEach((value) => parts.push(noInfer(label(mixedKey(value)))))","mixed.forEach((value) => parts.push(label(mixedKey(value))))"),
 'members':("inferKeysOf(value).map((key) => noInfer(label(key)))","inferKeysOf(value).map((key) => label(key))"),
 'result':("parts.push(lambdaInside || bareSink(sink) ? text : noInfer(text))","parts.push(text)"),
 'receiver':("receiverCallbackParam(value, slot) ? noInfer(label(ownLabel(value, slot))) : label(ownLabel(value, slot))","label(ownLabel(value, slot))"),
 'callbackParam':("isCallbackParameter(value.source) ? noInfer(memberText(slot, voidTolerant(value), true)) : memberText(slot, voidTolerant(value), true)","memberText(slot, voidTolerant(value), true)"),
 'openDerived':("? noInfer(label(key)) : label(key)))","? label(key) : label(key)))"),
}
HUNT='node tools/hunt.mjs 150 %s --let --cb --shapes --locals --nest --ctl --wide --ret --jobs 2 --samples 60 | tail -2'
import sys
sites['baseline']=("? noInfer(label(key)) : label(key)))","? noInfer(label(key)) : label(key)))")
for seed in (4400,):
    for name,(a,b) in ([('baseline',sites['baseline'])]+[(k,v) for k,v in sites.items() if k in ('mixed','result','receiver','callbackParam','openDerived')]):
        assert orig.count(a)==1,(name,orig.count(a))
        open(base+'src/reference/reference.ts','w').write(orig.replace(a,b))
        subprocess.run('node tools/dev.mjs snapshot tmp',shell=True,cwd=base,capture_output=True)
        out=subprocess.run(HUNT%seed,shell=True,cwd=base,capture_output=True,text=True).stdout.strip()
        print('==',name,seed,'|',out.replace(chr(10),' || '),flush=True)
open(base+'src/reference/reference.ts','w').write(orig)
subprocess.run('node tools/dev.mjs snapshot tmp',shell=True,cwd=base,capture_output=True)
print('done',flush=True)
