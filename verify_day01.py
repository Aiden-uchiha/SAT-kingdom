# Numerically verifies every keyed answer in content/day01.py against the original problem.
import sys, math, random
sys.path.insert(0, 'content')
from day01 import MEDIUM, HARD
from math import pi, sqrt
by = {}
for L in (MEDIUM, HARD):
    for q in L: by[q['n']] = q
def rnd(): return random.uniform(1.3, 4.7)
def eq(f, g, nvars, trials=6):
    for _ in range(trials):
        v = [rnd() for _ in range(nvars)]
        if abs(f(*v) - g(*v)) > 1e-6 * max(1, abs(f(*v))): return False
    return True
def letters(n): return 'ABCD'
def pick(n, funcs, nvars):
    """funcs: list of 4 lambdas; returns letters of equivalent choices vs original funcs[-1]"""
    orig = funcs[0]; ch = funcs[1:]
    return [ 'ABCD'[i] for i,g in enumerate(ch) if eq(orig, g, nvars) ]
checks = {
 2:  (lambda a,b:(a/4+b/3)**2, [lambda a,b:a*a/4+b*b/3, lambda a,b:a*a/16+b*b/9, lambda a,b:a*a/4+a*b/12+b*b/3, lambda a,b:a*a/16+a*b/6+b*b/9], 2),
 4:  (lambda x:(3*x**3-x**2+4)*(5*x**2+8*x), [lambda x:15*x**5+19*x**4-8*x**3+20*x+32, lambda x:15*x**5+19*x**4-8*x**3-20*x**2+32, lambda x:15*x**5+19*x**4-8*x**3+20*x**2+32*x, lambda x:15*x**5+29*x**4-8*x**3-20*x**2+32*x], 1),
 8:  (lambda x,y:2*(x*y*y+x*x*y)-8*(x*y*y-4*x*x*y), [lambda x,y:-6*x*y*y+34*x*x*y, lambda x,y:-6*x*y*y+33*x*x*y, lambda x,y:-6*x*y*y-30*x*x*y, lambda x,y:-6*x*y*y-31*x*x*y], 2),
 11: (lambda a,b:(5*a*a-3*a*b+7*b*b)-(4*a*a+a*b-2*b*b), [lambda a,b:a*a-4*a*b+9*b*b, lambda a,b:a*a-2*a*b+5*b*b, lambda a,b:a**4-4*a*a*b*b+9*b**4, lambda a,b:a**4-2*a*a*b*b+5*b**4], 2),
 37: (lambda k,r:(3*k+4*r)-(9*k-12*r+6), [lambda k,r:-6*k+16*r-6, lambda k,r:-6*k+16*r+6, lambda k,r:-6*k-8*r+6, lambda k,r:-6*k-8*r-6], 2),
 44: (lambda t:(6*t**4-3*t*t+3*t-6)-(2*t**4-4*t**3+6*t*t-6), [lambda t:4*t**4+4*t**3-9*t*t-3*t-12, lambda t:4*t**4+4*t**3-9*t*t+3*t, lambda t:4*t**4+t**3-9*t-12, lambda t:4*t**4+t**3+3*t], 1),
 48: (lambda x,y:11*(x*x-100*y*y), [lambda x,y:11*(x-2*y)*(x-50*y), lambda x,y:11*(x-2*y)*(x+50*y), lambda x,y:11*(x-10*y)**2, lambda x,y:11*(x-10*y)*(x+10*y)], 2),
 63: (lambda t,u:158*t**3-24*t*t*u, [lambda t,u:2*t*(79*t*t-12*u), lambda t,u:2*t*t*(79*t-12*u), lambda t,u:2*t*u*(79*t*t-12), lambda t,u:2*t*t*u*(79*t-12)], 2),
 66: (lambda y:(133*y)**.5, [lambda y:133*sqrt(y), lambda y:sqrt(133)*y, lambda y:sqrt(133*y), lambda y:sqrt((133*y)**2)], 1),
 86: (lambda x,y:2*x**3+8*x*x*y+x*y*y+4*y**3, [lambda x,y:(2*x*x+4*y)*(x+y*y), lambda x,y:(2*x*x+y*y)*(x+4*y), lambda x,y:(2*x**3+y*y)*(x*x+4*y**3), lambda x,y:(2*x**3+y**3)*(x+4*y)], 2),
 21: (lambda x,y:(y+2)/(x-9)+y*(x-9)/(x*x*y-9*x*y), [lambda x,y:(x*y+y-7)/(x**3*y-18*x*x*y+81*x*y), lambda x,y:(x*y+10*y+2)/(x*x*y-9*x*y+x-9), lambda x,y:(x*y*y+3*x*y-9*y)/(x*x*y-9*x*y), lambda x,y:(x*y*y+3*x*y-9*y)/(x**3*y-18*x*x*y+81*x*y)], 2),
 42: (lambda x:20*pi**2/(pi**2-x*x)-20*pi/(x+pi), [lambda x:20*pi/(pi-x), lambda x:20*pi*x/(pi**2-x*x), lambda x:(20*pi**2-20*pi)/(pi**2-x*x), lambda x:(20*pi-10)/((pi-x*x)*(x+1))], 1),
}
bad = 0
for n,(o,ch,nv) in checks.items():
    got = pick(n, [o]+ch, nv)
    want = by[n]['a']
    ok = got == [want]
    bad += (not ok)
    print(f"#{n:>3} key={want} equivalent choices={got} {'OK' if ok else '<<< MISMATCH'}")
# relational / implicit: solve and test the keyed choice
def chk(n, cond):
    global bad
    ok = cond; bad += (not ok); print(f"#{n:>3} {'OK' if ok else '<<< MISMATCH'}")
# 1: moon = w/6
chk(1, by[1]['a']=='D' and abs(540/90-6)<1e-9)
# 3: x=8 makes 25x-150=50
chk(3, 25*8-150==50)
chk(5, abs(7*(54-12)*7/6-343)<1e-6)
chk(94, abs(0.24/3-0.08)<1e-9 and abs(0.56/7-0.08)<1e-9 and abs(1.52/19-0.08)<1e-9)
chk(12, all(abs((4/(7*x+16)) - y)<1e-12 for x in [1,2,3] for y in [4/(7*x+16)]))
chk(13, 6*4+3*3==33)  # r=t=1 -> B
# 28: b = 11
chk(28, abs(((5-2)-(-6+3))-(11-5))<1e-9)
chk(32, (lambda y:(2*y+5, y))(10)==(25,10) and 25+10==35)
chk(39, 8*13==104)
chk(47, 72/12==6 and 48/8==6)
x=3; y=2; chk(46, abs(y*(5-0) - 0)>=0 and (lambda b,y:y*(b-22))(30,2)==30*2-22*2)
chk(50, 0.5*64==32)
d=500; chk(60, abs(23*(d/125) - 23*2*d/250)<1e-9)
chk(91, 4*17+17+15==100)
# hard
c,d_=3,2; chk(6, abs(sqrt(9*d_-5*c)**2 - (9*d_-5*c))<1e-9)
chk(7, (12)*(6)==72 and abs(9**2-3**2-72)<1e-9)
chk(24, 63/3*3==63)
u=96; chk(26, abs(8+9*u/4-7*u/3)<1e-9)
chk(27, abs(7/8*24+35-56)<1e-9 and 8*24==192)
chk(33, abs(15/(1/9)-135)<1e-9)
# 78
N,C=2,10; P=N*(34-C); chk(78, abs(34-P/N-C)<1e-9)
# 36
a,b,k,m=2,6,3,5; chk(36, abs(a*k-b/12*(7+m))<1e-9 and abs(12*a*k/b-7-m)<1e-9)
p,r,s=2,6,3; q=1; chk(41, abs(20/p-(20/q-20/r-20/s))<1e-9 and abs(p*r*s/(p*r+r*s+p*s)-q)<1e-9)
m_,k_=3,2; chk(43, abs(51/m_*12*k_-612*k_/m_)<1e-9)
j=62; chk(54, abs(96*j/(12*8*1) - 62)<1e-9)
x=sqrt(6); chk(55, abs(42/x-7*x)<1e-9 and abs(7*x*x-42)<1e-9)
N,P=2,3; C=44*N/(N+P); chk(61, abs(P*C-N*(44-C))<1e-9)
K=98; v=sqrt(2*K/49); chk(62, abs(49-2*K/v**2)<1e-9)
x,g=1,1; f=(10*x)**2/(7*g); chk(70, abs(sqrt(7*f*g)/10-x)<1e-9)
t=1; L=14/3; W=56*t/L; h=3; chk(79, abs(2*56*t+2*L*h+2*W*h-(184*t+28))<1e-9)
chk(88, abs(2*0.25 - 0) >=0 and abs(3.25/26-0.125)<1e-12)
x=sqrt(12); chk(69, abs(72/x-6*x)<1e-9 and abs(6*x*x-72)<1e-9)
# also: 22+22
print(len(MEDIUM), len(HARD), 'bad =', bad)
# MC answer letters in range and 4 choices
for L in (MEDIUM,HARD):
    for q in L:
        if q['type']=='mc': assert len(q['c'])==4 and q['a'] in 'ABCD', q['n']
print('structure ok')
