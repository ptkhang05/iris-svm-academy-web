"""Iris Lab: teaching companion, not an upstream project script.
Usage: python learn_project.py --repo C:/iris_svm gui|data|train|fixed|sim
No board is required. Writes only iris_lab_outputs/ in the selected repository.
"""
import argparse, csv, importlib.util, json, math, queue, subprocess, sys, threading
from pathlib import Path

COMMIT='e7f7f956ce1763e2ac330a307f2bbeee6f584cea'

def module(repo):
    spec=importlib.util.spec_from_file_location('iris_gen',repo/'model/standard/gen_data.py')
    gen=importlib.util.module_from_spec(spec);spec.loader.exec_module(gen)
    return gen

def read_data(repo):
    ref=repo/'reference/iris_svm_de2i_150_last_run'
    with (ref/'data/iris.csv').open() as f:rows=list(csv.DictReader(f))
    x=[[float(r[n]) for n in ['sepal_length','sepal_width','petal_length','petal_width']] for r in rows]
    y=[int(r['label']) for r in rows]
    split=json.loads((ref/'data/split_indices.json').read_text())
    return x,y,split

def run_data(repo,emit=print):
    x,y,s=read_data(repo)
    emit('DATA: 150 bong hoa, 4 so do cm, 3 loai.')
    emit(f'Train/test = {len(s["train_indices"])}/{len(s["test_indices"])}; khong trung mau: {not(set(s["train_indices"]) & set(s["test_indices"]))}')
    emit(f'Mau #38: x={x[38]}, label={y[38]} (setosa).')
    emit('Thu tu: dai dai hoa, rong dai hoa, dai canh hoa, rong canh hoa.')
    return x,y,s

def run_train(repo,emit=print):
    import numpy as np
    from sklearn.preprocessing import StandardScaler
    from sklearn.svm import LinearSVC
    from sklearn.metrics import confusion_matrix
    import sklearn
    x,y,split=read_data(repo);x=np.array(x);y=np.array(y)
    tr,te=split['train_indices'],split['test_indices']
    sc=StandardScaler().fit(x[tr]);clf=LinearSVC(C=1,dual='auto',max_iter=10000,random_state=42).fit(sc.transform(x[tr]),y[tr])
    w=clf.coef_/sc.scale_;b=clf.intercept_-(clf.coef_*sc.mean_/sc.scale_).sum(axis=1)
    emit(f'TRAIN: Python {sys.version.split()[0]}, sklearn {sklearn.__version__}')
    emit('StandardScaler chi fit tren 120 mau train; LinearSVC C=1, seed=42.')
    emit('Fold: W_prime = W / sigma; b_prime = b - sum(W*mu/sigma).')
    result={'source_commit':COMMIT,'W_folded':w.tolist(),'B_folded':b.tolist(),'formats':{}}
    gen=module(repo);matches=0
    for fmt,width in gen.FORMATS.items():
        f=width-4;aw=width*2+4
        wq=[[gen.quantize(float(v),f,width) for v in row] for row in w]
        bq=[gen.quantize(float(v),2*f,aw) for v in b]
        ref=gen.parse_coeffs(repo/f'reference/iris_svm_de2i_150_last_run/rtl/generated/coeffs_folded_{fmt}.vh')
        exact=sum(a==c for a,c in zip(sum(wq,[])+bq,sum(ref['W'],[])+ref['B']));matches+=exact
        pred=[max(range(3),key=lambda k:sum(gen.quantize(float(xi),f,width)*wq[k][i] for i,xi in enumerate(row))+bq[k]) for row in x]
        ntest=sum(pred[i]==y[i] for i in te);nall=sum(pred[i]==y[i] for i in range(150))
        emit(f'{fmt}: he so khop {exact}/15; test {ntest}/30; all {nall}/150 (gom train).')
        result['formats'][fmt]={'Wq':wq,'Bq':bq,'correct_test':int(ntest),'correct_all':int(nall),'confusion_test':confusion_matrix(y[te],np.array(pred)[te]).tolist()}
    out=repo/'iris_lab_outputs';out.mkdir(exist_ok=True)
    (out/'training.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
    emit(f'Ket qua: {out / "training.json"}')
    if matches!=45:raise RuntimeError(f'He so chi khop {matches}/45; can kiem tra version/cau hinh.')
    emit('PASS: 45/45 he so luong tu giong repo. Day khong phai phep do board.')
    return result

def run_fixed(repo,emit=print):
    gen=module(repo)
    for width,f in [(8,4),(12,8),(16,12)]:
        q=gen.quantize(1.5,f,width);emit(f'1.5 cm -> Q4.{f}: q={q}, hex=0x{q:0{width//4}X}, doc lai={q/(2**f)}')
    emit('Q4.12: x va w x4096; tich va bias x16777216; accumulator 36 bit.')
    emit('Q4.4: 8 cm bi bao hoa ve 7.9375 cm. It bit hon co doi chac.')

def run_sim(repo,emit=print):
    for name in ['core_parallel_q4_12','core_shared_q4_12']:
        emit(f'RUN: python sim/run_all.py {name}')
        p=subprocess.run([sys.executable,'sim/run_all.py',name],cwd=repo,capture_output=True,text=True)
        emit(p.stdout.strip())
        if p.returncode:raise RuntimeError(p.stderr or 'Simulation failed; read results/verification/logs. Close other Questa sessions if license is busy.')
    emit('Mo phong noi tiep da xong. Khong can board.')

def gui(repo):
    import tkinter as tk
    from tkinter import ttk
    app=tk.Tk();app.title('Iris Lab - Python project practice');app.geometry('1050x720');app.minsize(850,600)
    app.configure(bg='#f2f5f1');style=ttk.Style();style.theme_use('clam')
    style.configure('TButton',font=('Segoe UI',11),padding=12)
    tk.Label(app,text='IRIS LAB  /  BAN SVM CHUAN',font=('Segoe UI',13,'bold'),fg='#24624d',bg='#f2f5f1').pack(anchor='w',padx=25,pady=(20,5))
    tk.Label(app,text='Tu du lieu den he so dung cho FPGA',font=('Segoe UI',24,'bold'),fg='#193b34',bg='#f2f5f1').pack(anchor='w',padx=25)
    tk.Label(app,text='1. Doc du lieu    2. Train va fold    3. Xem so nguyen    4. Kiem tra RTL',font=('Segoe UI',12),bg='#f2f5f1',fg='#52685c').pack(anchor='w',padx=25,pady=10)
    buttons=tk.Frame(app,bg='#f2f5f1');buttons.pack(fill='x',padx=25,pady=10)
    text=tk.Text(app,bg='#14382d',fg='#ebf3df',font=('Consolas',12),wrap='word',padx=18,pady=16,relief='flat');text.pack(expand=True,fill='both',padx=25,pady=(10,15))
    status=tk.StringVar(value='Cong cu hoc bo sung cua web. Khong ket noi bo that.')
    tk.Label(app,textvariable=status,font=('Segoe UI',11),bg='#f2f5f1',fg='#52685c').pack(anchor='w',padx=25,pady=(0,15))
    q=queue.Queue();working=False;all_buttons=[]
    def start(fn):
        nonlocal working
        if working:return
        working=True
        for b in all_buttons:b.configure(state='disabled')
        text.insert('end','\n'+'='*62+'\n');status.set('Dang tinh / chay that, vui long doi...')
        def job():
            try:fn(repo,q.put);q.put(('done',True))
            except Exception as e:q.put('ERROR: '+str(e));q.put(('done',False))
        threading.Thread(target=job,daemon=True).start()
    for label,fn in [('1. Doc du lieu',run_data),('2. Train SVM + fold',run_train),('3. So co dinh',run_fixed),('4. Mo phong RTL',run_sim)]:
        b=ttk.Button(buttons,text=label,command=lambda f=fn:start(f));b.pack(side='left',padx=(0,10));all_buttons.append(b)
    def tick():
        nonlocal working
        while not q.empty():
            val=q.get()
            if isinstance(val,tuple):
                working=False
                for b in all_buttons:b.configure(state='normal')
                status.set('Xong. Xem log va tep dau ra; tiep tuc buoc ke tiep.' if val[1] else 'Co loi. Doc thong bao; khong coi la PASS.')
            else:text.insert('end',val+'\n');text.see('end')
        app.after(100,tick)
    text.insert('end',f'Repository: {repo}\nCommit khoa hoc: {COMMIT}\n\nHay bam "1. Doc du lieu" de bat dau.\n')
    tick();app.mainloop()

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--repo',type=Path,required=True);ap.add_argument('step',choices=['data','train','fixed','sim','gui']);a=ap.parse_args();repo=a.repo.resolve()
    if not (repo/'model/standard/gen_data.py').exists():ap.error('Not the expected Iris repository root.')
    if a.step=='gui':gui(repo)
    else:{'data':run_data,'train':run_train,'fixed':run_fixed,'sim':run_sim}[a.step](repo)
if __name__=='__main__':main()
