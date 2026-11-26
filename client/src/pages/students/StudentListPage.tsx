import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, ChevronDown, GraduationCap, Users, CheckCircle, XCircle, MinusCircle, Clock } from 'lucide-react';
import { api, unwrap } from '@/lib/axios';
import { Student, StudentStatus, Gender, PaginatedResponse } from '@school-mgmt/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { StudentRegistrationDrawer } from '@/components/students/StudentRegistrationDrawer';
import { cn } from '@/lib/utils';

const statusColors: Record<StudentStatus, string> = {
  ACTIVE: 'bg-green-100 text-green-800',
  GRADUATED: 'bg-blue-100 text-blue-800',
  TRANSFERRED: 'bg-purple-100 text-purple-800',
  SUSPENDED: 'bg-yellow-100 text-yellow-800',
  WITHDRAWN: 'bg-red-100 text-red-800',
};

const statusIcons: Record<StudentStatus, React.ReactNode> = {
  ACTIVE: <CheckCircle className="w-4 h-4" />,
  GRADUATED: <GraduationCap className="w-4 h-4" />,
  TRANSFERRED: <Users className="w-4 h-4" />,
  SUSPENDED: <Clock className="w-4 h-4" />,
  WITHDRAWN: <XCircle className="w-4 h-4" />,
};

const genderColors: Record<Gender, string> = {
  MALE: 'bg-blue-100 text-blue-800',
  FEMALE: 'bg-pink-100 text-pink-800',
  OTHER: 'bg-gray-100 text-gray-800',
};

export function StudentListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StudentStatus | ''>('');
  const [classLevelId, setClassLevelId] = useState('');
  const [genderFilter, setGenderFilter] = useState<Gender | ''>('');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['students', { page, limit, search, status: statusFilter, classLevelId, gender: genderFilter }],
    queryFn: () => unwrap(api.get<PaginatedResponse<Student>>('/students', {
      params: { page, limit, search, status: statusFilter || undefined, classLevelId: classLevelId || undefined, gender: genderFilter || undefined },
    })),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => unwrap(api.delete(`/students/${id}`)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
  });

  const handleStatusChange = async (studentId: string, newStatus: StudentStatus) => {
    try {
      await unwrap(api.patch(`/students/${studentId}/status`, { status: newStatus }));
      queryClient.invalidateQueries({ queryKey: ['students'] });
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleDelete = (id: string) => {
    if (confirm('Are you sure you want to delete this student? This action cannot be undone.')) {
      deleteMutation.mutate(id);
    }
  };

  const students = data?.data || [];
  const meta = data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Students</h1>
          <p className="text-gray-500">Manage student records and enrollments</p>
        </div>
        <Button onClick={() => setDrawerOpen(true)}>
          <Plus className="w-4 h-4 mr-2" />
          Register Student
        </Button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search by name, admission number..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="pl-10"
            />
          </div>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v as StudentStatus); setPage(1); }}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Statuses</SelectItem>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="GRADUATED">Graduated</SelectItem>
              <SelectItem value="TRANSFERRED">Transferred</SelectItem>
              <SelectItem value="SUSPENDED">Suspended</SelectItem>
              <SelectItem value="WITHDRAWN">Withdrawn</SelectItem>
            </SelectContent>
          </Select>
          <Select value={genderFilter} onValueChange={(v) => { setGenderFilter(v as Gender); setPage(1); }}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder="All Genders" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Genders</SelectItem>
              <SelectItem value="MALE">Male</SelectItem>
              <SelectItem value="FEMALE">Female</SelectItem>
              <SelectItem value="OTHER">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Student Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-gray-50">
              <TableHead className="w-36">Admission No.</TableHead>
              <TableHead>Name</TableHead>
              <TableHead className="w-32">Gender</TableHead>
              <TableHead className="w-40">Status</TableHead>
              <TableHead className="w-40">Class / Stream</TableHead>
              <TableHead className="w-60 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8">
                  <div className="flex items-center justify-center gap-2">
                    <svg className="animate-spin h-5 w-5 text-primary" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Loading students...
                  </div>
                </TableCell>
              </TableRow>
            ) : students.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                  No students found. <Button variant="ghost" className="ml-2" onClick={() => setDrawerOpen(true)}>Register first student</Button>
                </TableCell>
              </TableRow>
            ) : (
              students.map((student) => (
                <TableRow key={student.id} className="hover:bg-gray-50">
                  <TableCell className="font-mono text-sm font-medium">{student.admissionNumber}</TableCell>
                  <TableCell>
                    <div>
                      <p className="font-medium">{student.firstName} {student.middleName ? student.middleName + ' ' : ''}{student.lastName}</p>
                      <p className="text-sm text-gray-500">DOB: {new Date(student.dateOfBirth).toLocaleDateString()}</p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className={genderColors[student.gender]}>
                      {student.gender}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className={cn('flex items-center gap-1.5', statusColors[student.status])}>
                      {statusIcons[student.status]}
                      {student.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">
                      {student.classLevel ? (
                        <>
                          <p className="font-medium">{student.classLevel.name}</p>
                          {student.stream && <p className="text-gray-500">{student.stream.name}</p>}
                        </>
                      ) : (
                        <span className="text-gray-400">Not assigned</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/students/${student.id}`)}
                        className="text-primary hover:text-primary/80"
                      >
                        View
                      </Button>
                      <Select
                        value={student.status}
                        onValueChange={(v) => handleStatusChange(student.id, v as StudentStatus)}
                        disabled={deleteMutation.isPending}
                      >
                        <SelectTrigger className="w-36">
                          <SelectValue />
                          <ChevronDown className="w-4 h-4" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ACTIVE">Active</SelectItem>
                          <SelectItem value="SUSPENDED">Suspended</SelectItem>
                          <SelectItem value="GRADUATED">Graduated</SelectItem>
                          <SelectItem value="TRANSFERRED">Transferred</SelectItem>
                          <SelectItem value="WITHDRAWN">Withdrawn</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(student.id)}
                        disabled={deleteMutation.isPending}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <MinusCircle className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        {meta && meta.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-gray-200">
            <Pagination
              currentPage={page}
              totalPages={meta.totalPages}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Registration Drawer */}
      <StudentRegistrationDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        onSuccess={() => {
          setDrawerOpen(false);
          queryClient.invalidateQueries({ queryKey: ['students'] });
        }}
      />
    </div>
  );
}