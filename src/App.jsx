import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, Moon, Sun, Download, TrendingUp, Filter, AlertTriangle, CheckCircle, LayoutDashboard, LogOut, Eye, EyeOff } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ReferenceLine } from 'recharts';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from './supabase';
import './index.css';

const MONTHS_ALL = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];
const WEEKS_PER_MONTH = 4;
const ALL_WEEKS_FULL = MONTHS_ALL.flatMap(m => Array.from({ length: WEEKS_PER_MONTH }, (_, i) => `${m} ${i + 1}주`));

const PROJECT_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#0d9488', '#8b5cf6', '#ec4899', '#06b6d4'];

const INITIAL_PROJECTS = [
  {
    id: uuidv4(),
    name: 'FLV 프로젝트 시스템 안정화',
    dept: 'HW, Cartridge',
    start_date: '2022-01-01',
    end_date: '2022-06-30',
    color: PROJECT_COLORS[0],
    resources: Array(ALL_WEEKS_FULL.length).fill(0).map((_, i) => i < 12 ? 0.3 : 0)
  },
  {
    id: uuidv4(),
    name: 'MAL 바이오 시스템 통합 테스트',
    dept: 'SW, Bio',
    start_date: '2022-05-01',
    end_date: '2022-12-31',
    color: PROJECT_COLORS[1],
    resources: Array(ALL_WEEKS_FULL.length).fill(0).map((_, i) => i >= 16 ? 0.5 : 0)
  }
];

function App() {
  const [projects, setProjects] = useState(INITIAL_PROJECTS);
  const [currentStaff, setCurrentStaff] = useState(1);
  const [draggedIdx, setDraggedIdx] = useState(null);
  const [theme, setTheme] = useState('dark');
  const [viewMode, setViewMode] = useState('all');
  const [loading, setLoading] = useState(true);
  const [workspace, setWorkspace] = useState(localStorage.getItem('qa_workspace') || '');
  const [wsInput, setWsInput] = useState('');

  useEffect(() => {
    if (workspace) {
      fetchProjects();
      localStorage.setItem('qa_workspace', workspace);
    }
  }, [workspace]);

  // Load local settings (theme, staff, viewMode)
  useEffect(() => {
    const savedStaff = localStorage.getItem('qa_currentStaff');
    const savedTheme = localStorage.getItem('qa_theme');
    const savedViewMode = localStorage.getItem('qa_viewMode');

    if (savedStaff) setCurrentStaff(parseFloat(savedStaff));
    if (savedTheme) setTheme(savedTheme);
    if (savedViewMode) setViewMode(savedViewMode);
  }, []);

  const fetchProjects = async () => {
    if (!workspace) return;
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('workspace', workspace)
        .order('updated_at', { ascending: true });

      if (error) throw error;

      if (data && data.length > 0) {
        setProjects(data);
      } else {
        // If no projects in DB, initialize with default and save
        const projectsToInsert = INITIAL_PROJECTS.map(p => ({
          ...p,
          updated_at: new Date().toISOString()
        }));

        const { error: insertError } = await supabase.from('projects').insert(projectsToInsert);
        if (insertError) throw insertError;
        setProjects(INITIAL_PROJECTS);
      }
    } catch (error) {
      console.error('Error fetching projects:', error.message);
    } finally {
      setLoading(false);
    }
  };

  // Local settings still use localStorage for speed
  useEffect(() => {
    localStorage.setItem('qa_currentStaff', currentStaff.toString());
  }, [currentStaff]);

  useEffect(() => {
    localStorage.setItem('qa_theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('qa_viewMode', viewMode);
  }, [viewMode]);

  // Months for current view
  const currentMonths = useMemo(() => {
    if (viewMode === 'h1') return MONTHS_ALL.slice(0, 6);
    if (viewMode === 'h2') return MONTHS_ALL.slice(6, 12);
    return MONTHS_ALL;
  }, [viewMode]);

  const currentWeeks = useMemo(() => {
    return currentMonths.flatMap(m => Array.from({ length: WEEKS_PER_MONTH }, (_, i) => `${m} ${i + 1}주`));
  }, [currentMonths]);

  const weekIndices = useMemo(() => {
    const startIdx = viewMode === 'h2' ? 24 : 0;
    const length = viewMode === 'all' ? 48 : 24;
    return Array.from({ length }, (_, i) => startIdx + i);
  }, [viewMode]);

  // Calculations — exclude hidden projects
  const weeklyRequired = useMemo(() => {
    return ALL_WEEKS_FULL.map((_, weekIdx) => {
      return projects
        .filter(p => !p.is_hidden)
        .reduce((sum, p) => sum + (parseFloat(p.resources[weekIdx]) || 0), 0);
    });
  }, [projects]);

  const stats = useMemo(() => {
    const filteredRequired = weekIndices.map(idx => weeklyRequired[idx]);
    const avg = filteredRequired.reduce((a, b) => a + b, 0) / (filteredRequired.length || 1);
    const max = Math.max(...filteredRequired, 0);
    const shortageWeeks = filteredRequired.filter(v => v > currentStaff).length;
    return { avg, max, shortageWeeks };
  }, [weeklyRequired, weekIndices, currentStaff]);

  const chartData = weekIndices.map(idx => ({
    name: ALL_WEEKS_FULL[idx],
    required: weeklyRequired[idx],
    current: currentStaff,
  }));

  const addProject = async () => {
    const newProject = {
      id: uuidv4(),
      name: '새 프로젝트 명칭 입력',
      dept: '-',
      start_date: new Date().toISOString().split('T')[0],
      end_date: new Date().toISOString().split('T')[0],
      color: PROJECT_COLORS[projects.length % PROJECT_COLORS.length],
      resources: Array(ALL_WEEKS_FULL.length).fill(0),
      workspace: workspace,
      is_hidden: false,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase.from('projects').insert([newProject]);
    if (!error) {
      setProjects([...projects, newProject]);
    } else {
      console.error('Error adding project:', error.message);
    }
  };

  const handleDragStart = (e, index) => {
    setDraggedIdx(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = async (e, targetIdx) => {
    e.preventDefault();
    if (draggedIdx === null || draggedIdx === targetIdx) return;

    const items = [...projects];
    const draggedItem = items[draggedIdx];
    items.splice(draggedIdx, 1);
    items.splice(targetIdx, 0, draggedItem);

    setProjects(items);
    setDraggedIdx(null);

    // Maintain order by updating updated_at for all items sequentially
    // Using small increments (100ms) to ensure sequential ordering in DB
    const baseTime = Date.now();
    const itemsForDb = items.map((p, idx) => ({
      ...p,
      updated_at: new Date(baseTime + idx * 100).toISOString()
    }));

    const { error } = await supabase.from('projects').upsert(itemsForDb);
    if (error) {
      console.error('Error updating project order:', error.message);
    }
  };

  const updateResource = async (projId, weekIdx, value) => {
    const numericValue = parseFloat(value) || 0;
    const project = projects.find(p => p.id === projId);
    if (!project) return;

    const updatedResources = project.resources.map((r, i) => i === weekIdx ? numericValue : r);

    // Update locally first for snappiness
    setProjects(projects.map(p =>
      p.id === projId ? { ...p, resources: updatedResources } : p
    ));

    // Async update to DB
    const { error } = await supabase.from('projects').update({ resources: updatedResources }).eq('id', projId);
    if (error) {
      console.error('Error updating resource:', error.message);
    }
  };

  const handleFieldUpdate = async (projId, field, value) => {
    // Basic validation for date fields to prevent DB errors on empty strings
    if ((field === 'start_date' || field === 'end_date') && !value) return;

    setProjects(projects.map(p => p.id === projId ? { ...p, [field]: value } : p));
    const { error } = await supabase.from('projects').update({ [field]: value }).eq('id', projId);
    if (error) {
      console.error(`Error updating field ${field}:`, error.message);
    }
  };

  const removeProject = async (id) => {
    if (!window.confirm('정말 이 프로젝트를 삭제하시겠습니까?')) return;

    const { error } = await supabase.from('projects').delete().eq('id', id);
    if (!error) {
      setProjects(projects.filter(p => p.id !== id));
    } else {
      console.error('Error removing project:', error.message);
    }
  };

  const toggleHidden = async (projId) => {
    const project = projects.find(p => p.id === projId);
    if (!project) return;
    const newHidden = !project.is_hidden;
    setProjects(projects.map(p => p.id === projId ? { ...p, is_hidden: newHidden } : p));
    const { error } = await supabase.from('projects').update({ is_hidden: newHidden }).eq('id', projId);
    if (error) console.error('Error toggling hidden:', error.message);
  };

  // Render Login/Entry Screen if no workspace is set
  if (!workspace) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0f172a',
        color: 'white',
        fontFamily: 'inherit'
      }}>
        <div style={{
          background: '#1e293b',
          padding: '2.5rem',
          borderRadius: '1rem',
          width: '100%',
          maxWidth: '400px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          textAlign: 'center'
        }}>
          <div style={{ marginBottom: '2rem' }}>
            <div style={{
              width: '64px',
              height: '64px',
              background: 'linear-gradient(135deg, #6366f1, #ec4899)',
              borderRadius: '1rem',
              margin: '0 auto 1.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <LayoutDashboard size={32} color="white" />
            </div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: '700', marginBottom: '0.5rem' }}>QA 리소스 분석기</h1>
            <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>워크스페이스 이름을 입력하여 시작하세요</p>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); if (wsInput.trim()) setWorkspace(wsInput.trim()); }}>
            <input
              type="text"
              placeholder="예: QA_Team_A"
              value={wsInput}
              onChange={(e) => setWsInput(e.target.value)}
              style={{
                width: '100%',
                padding: '0.75rem 1rem',
                borderRadius: '0.5rem',
                border: '1px solid #334155',
                backgroundColor: 'rgba(255, 255, 255, 0.05)',
                color: 'white',
                marginBottom: '1rem',
                fontSize: '1rem',
                outline: 'none',
                transition: 'border-color 0.2s'
              }}
              onFocus={(e) => e.target.style.borderColor = '#6366f1'}
              onBlur={(e) => e.target.style.borderColor = '#334155'}
            />
            <button
              type="submit"
              disabled={!wsInput.trim()}
              style={{
                width: '100%',
                padding: '0.75rem',
                borderRadius: '0.5rem',
                backgroundColor: wsInput.trim() ? '#6366f1' : '#334155',
                color: 'white',
                fontWeight: '600',
                border: 'none',
                cursor: wsInput.trim() ? 'pointer' : 'not-allowed',
                transition: 'opacity 0.2s',
                fontSize: '1rem'
              }}
              onMouseOver={(e) => e.target.style.opacity = '0.9'}
              onMouseLeave={(e) => e.target.style.opacity = '1'}
            >
              입장하기
            </button>
          </form>
          <p style={{ marginTop: '1.5rem', fontSize: '0.75rem', color: '#94a3b8' }}>
            팁: 같은 이름을 입력하면 팀원들과 데이터를 공유할 수 있습니다.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <header>
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: '800', background: 'linear-gradient(to right, var(--primary), #ec4899)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            QA RESOURCE ANALYZER
          </h1>
          <p style={{ color: 'var(--text-muted)', fontWeight: '500' }}>QA 인력 투입 최적화 및 리소스 병목 분석 도구</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          {/* Workspace Badge */}
          <button
            onClick={() => {
              if (window.confirm(`현재 워크스페이스: "${workspace}"\n다른 워크스페이스로 이동하시겠습니까?`)) {
                localStorage.removeItem('qa_workspace');
                setProjects([]);
                setWorkspace('');
                setWsInput('');
              }
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.4rem 0.85rem',
              borderRadius: '999px',
              background: 'linear-gradient(135deg, rgba(99,102,241,0.25), rgba(236,72,153,0.15))',
              border: '1px solid rgba(99,102,241,0.5)',
              color: 'white',
              fontSize: '0.82rem',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.2s',
              backdropFilter: 'blur(8px)'
            }}
            onMouseOver={(e) => e.currentTarget.style.background = 'linear-gradient(135deg, rgba(99,102,241,0.45), rgba(236,72,153,0.3))'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'linear-gradient(135deg, rgba(99,102,241,0.25), rgba(236,72,153,0.15))'}
            title="클릭하여 워크스페이스 변경"
          >
            <LayoutDashboard size={14} />
            <span>{workspace}</span>
            <span style={{ opacity: 0.6, fontSize: '0.7rem' }}>▼</span>
          </button>

          {/* View Mode Filter */}
          <div className="glass-card" style={{ padding: '0.25rem', display: 'flex', gap: '0.25rem', borderRadius: '0.75rem' }}>
            {['all', 'h1', 'h2'].map(mode => (
              <button
                key={mode}
                className={`btn ${viewMode === mode ? 'btn-primary' : ''}`}
                style={{ padding: '0.4rem 1rem', fontSize: '0.8rem', backgroundColor: viewMode === mode ? 'var(--primary)' : 'transparent', color: viewMode === mode ? 'white' : 'var(--text-muted)' }}
                onClick={() => setViewMode(mode)}
              >
                {mode === 'all' ? '전체' : mode === 'h1' ? '상반기' : '하반기'}
              </button>
            ))}
          </div>
          <button className="btn" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} style={{ border: '1px solid var(--border)' }}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </div>
      </header>

      <div className="summary-grid">
        <div className="glass-card stat-card">
          <div className="stat-label">평균 필요 인원</div>
          <div className="stat-value">{stats.avg.toFixed(2)}</div>
        </div>
        <div className="glass-card stat-card" style={{ borderLeft: '4px solid var(--danger)' }}>
          <div className="stat-label">최대 필요 인원</div>
          <div className="stat-value" style={{ color: 'var(--danger)' }}>{stats.max.toFixed(2)}</div>
        </div>
        <div className="glass-card stat-card" style={{ borderLeft: '4px solid var(--primary)' }}>
          <div className="stat-label">현재 가용 인원</div>
          <input
            type="number"
            className="input-cell stat-value"
            value={currentStaff}
            onChange={(e) => setCurrentStaff(parseFloat(e.target.value) || 0)}
            style={{ width: '80px', textAlign: 'left' }}
          />
        </div>
        <div className="glass-card stat-card" style={{ borderLeft: stats.shortageWeeks > 0 ? '4px solid var(--danger)' : '4px solid var(--success)' }}>
          <div className="stat-label">리소스 부족 주간</div>
          <div className="stat-value" style={{ color: stats.shortageWeeks > 0 ? 'var(--danger)' : 'var(--success)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {stats.shortageWeeks}주 {stats.shortageWeeks > 0 ? <AlertTriangle size={20} /> : <CheckCircle size={20} />}
          </div>
        </div>
      </div>

      <div className="glass-card" style={{ marginBottom: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-muted)' }}>PROJECT RESOURCE GRID</h2>
          <button className="btn btn-primary" onClick={addProject}>
            <Plus size={18} /> 프로젝트 추가
          </button>
        </div>

        <div className="table-container">
          <table>
            <thead>
              <tr style={{ height: '40px' }}>
                <th rowSpan="2" className="sticky-col col-no">No</th>
                <th rowSpan="2" className="sticky-col col-proj">프로젝트 명칭</th>
                <th rowSpan="2" className="sticky-col col-dept">담당 부서</th>
                <th rowSpan="2" className="sticky-col col-period">전체 일정</th>
                {currentMonths.map(m => <th key={m} colSpan={WEEKS_PER_MONTH} style={{ borderBottom: '2px solid var(--primary)' }}>{m}</th>)}
                <th rowSpan="2" style={{ width: '60px' }}>삭제</th>
              </tr>
              <tr style={{ height: '40px' }}>
                {currentWeeks.map((w, i) => <th key={i} style={{ minWidth: '45px', fontSize: '11px' }}>{w.split(' ')[1]}</th>)}
              </tr>
            </thead>
            <tbody>
              {projects.map((p, idx) => (
                <tr
                  key={p.id}
                  style={{
                    height: '56px',
                    opacity: draggedIdx === idx ? 0.4 : p.is_hidden ? 0.35 : 1,
                    filter: p.is_hidden ? 'grayscale(60%)' : 'none',
                    transition: 'opacity 0.2s, filter 0.2s'
                  }}
                  draggable
                  onDragStart={(e) => handleDragStart(e, idx)}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, idx)}
                >
                  <td className="sticky-col col-no" style={{ textAlign: 'center' }}>
                    <button
                      onClick={() => toggleHidden(p.id)}
                      title={p.is_hidden ? '활성화' : '숨기기'}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: p.is_hidden ? 'var(--text-muted)' : 'var(--primary)',
                        opacity: p.is_hidden ? 0.5 : 1,
                        padding: '2px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto'
                      }}
                    >
                      {p.is_hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{idx + 1}</span>
                  </td>
                  <td className="sticky-col col-proj">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <div style={{ width: '4px', height: '1.5rem', backgroundColor: p.color, borderRadius: '2px', opacity: p.is_hidden ? 0.4 : 1 }}></div>
                      <input className="input-cell" disabled={p.is_hidden} style={{ textAlign: 'left', fontWeight: '500', textDecoration: p.is_hidden ? 'line-through' : 'none', color: p.is_hidden ? 'var(--text-muted)' : 'inherit' }} value={p.name} onChange={(e) => handleFieldUpdate(p.id, 'name', e.target.value)} />
                    </div>
                  </td>
                  <td className="sticky-col col-dept"><input className="input-cell" disabled={p.is_hidden} value={p.dept} onChange={(e) => handleFieldUpdate(p.id, 'dept', e.target.value)} /></td>
                  <td className="sticky-col col-period">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      <input type="date" className="date-picker-cell" disabled={p.is_hidden} value={p.start_date} onChange={(e) => handleFieldUpdate(p.id, 'start_date', e.target.value)} />
                      <input type="date" className="date-picker-cell" disabled={p.is_hidden} value={p.end_date} onChange={(e) => handleFieldUpdate(p.id, 'end_date', e.target.value)} />
                    </div>
                  </td>
                  {weekIndices.map((absIdx) => {
                    const r = p.resources[absIdx];
                    return (
                      <td key={absIdx} style={{ minWidth: '45px', backgroundColor: !p.is_hidden && r > 0 ? `${p.color}15` : 'transparent', transition: 'background-color 0.2s' }}>
                        <input
                          type="number"
                          step="0.1"
                          className="input-cell"
                          disabled={p.is_hidden}
                          style={{ color: !p.is_hidden && r > 0 ? p.color : 'var(--text-muted)', fontWeight: r > 0 ? '600' : '400' }}
                          value={r}
                          onChange={(e) => updateResource(p.id, absIdx, e.target.value)}
                        />
                      </td>
                    );
                  })}
                  <td>
                    <button onClick={() => removeProject(p.id)} style={{ color: 'var(--danger)', background: 'none', border: 'none', cursor: 'pointer', opacity: 0.6 }}>
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ backgroundColor: 'var(--bg-main)', fontWeight: 'bold' }}>
                <td colSpan="4" className="sticky-col" style={{ textAlign: 'right', paddingRight: '1rem', borderRight: '2px solid var(--border)' }}>필요 인원 합계</td>
                {weekIndices.map((idx) => {
                  const val = weeklyRequired[idx];
                  return (
                    <td key={idx} style={{ color: val > currentStaff ? 'var(--danger)' : 'inherit', fontSize: '0.9rem' }}>
                      {val > 0 ? val.toFixed(1) : ''}
                    </td>
                  );
                })}
                <td></td>
              </tr>
              <tr style={{ fontWeight: 'bold' }}>
                <td colSpan="4" className="sticky-col" style={{ textAlign: 'right', paddingRight: '1rem', borderRight: '1px solid var(--border)' }}>리소스 Gap (여유/부족)</td>
                {weekIndices.map((idx) => {
                  const val = weeklyRequired[idx];
                  const gap = currentStaff - val;
                  return (
                    <td key={idx} style={{ color: gap < 0 ? 'var(--danger)' : gap > 0 && val > 0 ? 'var(--success)' : 'var(--text-muted)', fontSize: '0.9rem' }}>
                      {val > 0 ? (gap > 0 ? `+${gap.toFixed(1)}` : gap.toFixed(1)) : ''}
                    </td>
                  );
                })}
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="glass-card chart-container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}>
            <TrendingUp size={20} /> RESOURCE TREND ANALYSIS
          </h2>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            <div style={{ width: '12px', height: '12px', borderRadius: '2px', backgroundColor: 'var(--primary)' }}></div> 필요 인원
            <div style={{ width: '12px', height: '2px', backgroundColor: 'var(--success)' }}></div> 현재 인원 (1)
          </div>
        </div>
        <ResponsiveContainer width="100%" height="90%">
          <AreaChart data={chartData} margin={{ top: 10, right: 100, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="colorRequiredFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.4} />
                <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="lineGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset={`${Math.max(0, Math.min(100, (1 - currentStaff / Math.max(stats.max, 1)) * 100))}%`} stopColor="var(--danger)" />
                <stop offset={`${Math.max(0, Math.min(100, (1 - currentStaff / Math.max(stats.max, 1)) * 100))}%`} stopColor="var(--primary)" />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="name"
              stroke="var(--text-muted)"
              fontSize={11}
              tickFormatter={(val) => val.includes('1주') ? val.split(' ')[0] : ''}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              stroke="var(--text-muted)"
              fontSize={11}
              axisLine={false}
              tickLine={false}
              ticks={[0, 1, 2, 3]}
              domain={[0, 3]}
            />
            <Tooltip
              contentStyle={{ backgroundColor: 'var(--bg-card)', borderRadius: '0.75rem', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              itemStyle={{ fontSize: '0.85rem' }}
            />
            <Area
              type="monotone"
              dataKey="required"
              stroke="url(#lineGradient)"
              strokeWidth={3}
              fillOpacity={1}
              fill="url(#colorRequiredFill)"
              name="필요 인원"
              animationDuration={1000}
            />
            <ReferenceLine
              y={currentStaff}
              stroke="var(--success)"
              strokeWidth={2}
              strokeDasharray="5 5"
              label={{ value: '현재 인원 가용선', position: 'right', fill: 'var(--success)', fontSize: 10, fontWeight: 600 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default App;
